using Api.Models;
using Api.Services;
using Api.Auth;
using Microsoft.Extensions.Caching.Memory;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.HttpOverrides;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddOpenApi();
builder.Services.AddHttpClient<TicketmasterClient>();
builder.Services.AddHttpClient<SeatGeekClient>();
builder.Services.AddMemoryCache();

// LLM verdict layer: without a Gemini key the classifier reports disabled and
// the whole layer (including blob reads) is inert — exact pre-LLM behavior.
builder.Services.AddHttpClient<IEventClassifier, GeminiEventClassifier>();
builder.Services.AddSingleton<IVerdictStore>(_ =>
{
    var geminiEnabled = !string.IsNullOrWhiteSpace(builder.Configuration["Gemini:ApiKey"]);
    var storageConn = builder.Configuration["Storage:ConnectionString"];
    if (!geminiEnabled)
        return new BlobVerdictStore(null);
    if (string.IsNullOrWhiteSpace(storageConn))
    {
        Console.WriteLine("Gemini enabled but Storage:ConnectionString missing - verdicts kept in memory only");
        return new BlobVerdictStore(null);
    }
    return new BlobVerdictStore(new AzureBlobStorage(storageConn));
});

// Extra origins (e.g. a separately hosted client) via Cors:AllowedOrigins
// (env: Cors__AllowedOrigins__0, Cors__AllowedOrigins__1, ...).
// Not needed when the API serves the client from wwwroot (same origin).
var allowedOrigins = builder.Configuration.AllowedClientOrigins();

builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
    {
        // Credentials: the client sends the sign-in cookie with /api/me/*
        // requests, which a cross-origin page can only read back when the
        // policy says so (and only for the origins listed above). A "*" entry
        // can't be combined with credentials (the policy throws on every
        // request), so it stays credential-less.
        policy.WithOrigins(allowedOrigins).AllowAnyHeader().AllowAnyMethod();
        if (!allowedOrigins.Contains("*"))
            policy.AllowCredentials();
    });
});

// Behind Container Apps ingress the socket peer is the proxy; restore the
// real client IP from X-Forwarded-For so the rate limiter partitions per
// visitor. The ingress is the only hop and its address isn't static, so
// trust the immediate proxy instead of pinning known networks.
builder.Services.Configure<ForwardedHeadersOptions>(options =>
{
    options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    options.KnownNetworks.Clear();
    options.KnownProxies.Clear();
});

// Per-IP fixed window on /api only — /healthz and static assets stay
// unlimited. 60/min is ~30x a real browsing session; the target is
// quota-burning loops (each uncached /api/games/{id} costs a Ticketmaster
// call against the 5k/day quota).
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(ctx =>
        ctx.Request.Path.StartsWithSegments("/api")
            ? RateLimitPartition.GetFixedWindowLimiter(
                ctx.Connection.RemoteIpAddress?.ToString() ?? "unknown",
                _ => new FixedWindowRateLimiterOptions
                {
                    PermitLimit = 60,
                    Window = TimeSpan.FromMinutes(1),
                    QueueLimit = 0,
                })
            : RateLimitPartition.GetNoLimiter("unlimited"));
});

// Optional accounts layer (Google OAuth + Azure SQL). Fully inert unless both
// a connection string and Google credentials are configured.
builder.Services.AddAccounts(builder.Configuration);

var app = builder.Build();

app.UseForwardedHeaders();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
    // In production the container sits behind the host's TLS-terminating
    // proxy, which enforces HTTPS; the app itself only listens on HTTP.
    app.UseHttpsRedirection();
}

app.UseCors();

// Serve the built client (copied into wwwroot by the Dockerfile).
// index.html must revalidate on every load (no-cache) or browsers cache it
// heuristically and returning visitors keep the previous deploy's bundle.
// Hashed /assets/ files never change content, so they cache forever.
var staticFiles = new StaticFileOptions
{
    OnPrepareResponse = ctx =>
    {
        ctx.Context.Response.Headers.CacheControl =
            ctx.Context.Request.Path.StartsWithSegments("/assets")
                ? "public, max-age=31536000, immutable"
                : "no-cache";
    }
};
app.UseDefaultFiles();
app.UseStaticFiles(staticFiles);

// Log every API request so failures can be traced to "reached the app or
// not" from container logs. Static/SPA traffic is excluded to keep noise down.
app.Use(async (ctx, next) =>
{
    await next();
    if (ctx.Request.Path.StartsWithSegments("/api"))
        Console.WriteLine(
            $"{ctx.Request.Method} {ctx.Request.Path}{ctx.Request.QueryString} " +
            $"-> {ctx.Response.StatusCode} [{ctx.Request.Protocol}, ua: {ctx.Request.Headers.UserAgent.ToString()[..Math.Min(40, ctx.Request.Headers.UserAgent.ToString().Length)]}]");
});

app.UseRateLimiter();

if (app.Configuration.AccountsEnabled())
{
    app.UseAuthentication();
    app.UseAuthorization();
}
app.MigrateAccountsDb();

// Liveness probe for hosting platforms.
app.MapGet("/healthz", () => Results.Ok("ok"));

// Path says "games", not "events": ad-block filter lists (EasyPrivacy,
// AdGuard) match "/api/event" URL fragments and kill the fetch client-side.
app.MapGet("/api/games", async (TicketmasterClient ticketmaster, IMemoryCache cache, HttpContext ctx) =>
{
    // Validate state code, default to "UT"
    var stateCode = ctx.Request.Query["stateCode"].FirstOrDefault() ?? "UT";
    if (stateCode.Length != 2 || !stateCode.All(char.IsLetter))
        stateCode = "UT";
    stateCode = stateCode.ToUpperInvariant();

    // Serve from cache when fresh; otherwise fetch from Ticketmaster.
    // Failed fetches are not cached, so a Ticketmaster hiccup doesn't stick for 5 minutes.
    var cacheKey = $"events:{stateCode}";
    if (!cache.TryGetValue(cacheKey, out List<SportEvent>? events))
    {
        Console.WriteLine($"Cache miss — fetching events from Ticketmaster for state: {stateCode}");
        events = await ticketmaster.GetEventsAsync(stateCode);
        if (events != null)
            cache.Set(cacheKey, events, TimeSpan.FromMinutes(5));
    }

    if (events == null)
        return Results.Problem("Failed to fetch events from Ticketmaster");

    return Results.Ok(events);
})
.WithName("GetEvents");

app.MapGet("/api/games/{id}", async (string id, TicketmasterClient ticketmaster, IMemoryCache cache) =>
{
    var cacheKey = $"event:{id}";
    if (!cache.TryGetValue(cacheKey, out SportEvent? ev))
    {
        (ev, var definitive) = await ticketmaster.GetEventByIdAsync(id);
        // Definitive misses are cached briefly so random-id probes don't
        // each burn a Ticketmaster call; hits keep the normal 5-minute TTL.
        // Transient upstream failures are never cached — a Ticketmaster
        // hiccup must not pin a 404 on a real event for the next minute.
        if (definitive)
            cache.Set(cacheKey, ev, ev == null ? TimeSpan.FromMinutes(1) : TimeSpan.FromMinutes(5));
    }

    return ev == null ? Results.NotFound() : Results.Ok(ev);
})
.WithName("GetEventById");

// Lazy per-event SeatGeek lookup. Lives under /api/games and avoids the
// words "event"/"ticket" in the path for the same ad-block reasons as the
// games route. 404 covers all "no link" cases: unconfigured, unknown id,
// or no confident match — the client keeps its search-link fallback.
app.MapGet("/api/games/{id}/seatgeek", async (string id, TicketmasterClient ticketmaster, SeatGeekClient seatGeek, IMemoryCache cache) =>
{
    if (!seatGeek.IsEnabled)
        return Results.NotFound();

    // Cache the lookup — including "no match" — so repeat visits don't
    // re-hit SeatGeek or Ticketmaster. The URL for an event is stable,
    // hence the long TTL; it outlives event:{id}, so it must be checked
    // first or warm links would still cost a Ticketmaster fetch.
    var linkKey = $"seatgeek:{id}";
    if (!cache.TryGetValue(linkKey, out string? url))
    {
        // Same cached source-event path as GetEventById.
        var eventKey = $"event:{id}";
        if (!cache.TryGetValue(eventKey, out SportEvent? ev))
        {
            (ev, var definitive) = await ticketmaster.GetEventByIdAsync(id);
            if (definitive)
                cache.Set(eventKey, ev, ev == null ? TimeSpan.FromMinutes(1) : TimeSpan.FromMinutes(5));
        }
        if (ev == null)
            return Results.NotFound();

        url = await seatGeek.FindEventUrlAsync(ev);
        cache.Set(linkKey, url, TimeSpan.FromHours(6));
    }

    return url == null ? Results.NotFound() : Results.Ok(new { url });
})
.WithName("GetSeatGeekLink");

app.MapAccountEndpoints();

// Client-side routing: send unmatched non-API paths to the SPA.
app.MapFallbackToFile("index.html", staticFiles);

app.Run();

// Exposes the implicit Program class to WebApplicationFactory-based tests.
public partial class Program { }
