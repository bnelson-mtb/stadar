using System.Net;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Api.Tests;

// The dev client (http://localhost:5173) calls the API on another port with
// `credentials: 'include'`. Browsers only expose such a response when it
// carries Access-Control-Allow-Credentials: true alongside an explicit
// (non-wildcard) Access-Control-Allow-Origin.
[TestClass]
public class CorsTests
{
    private const string DevClientOrigin = "http://localhost:5173";

    private static string? Header(HttpResponseMessage response, string name) =>
        response.Headers.TryGetValues(name, out var values) ? string.Join(",", values) : null;

    [TestMethod]
    public async Task AllowedOrigin_CredentialedRequest_GetsAllowCredentials()
    {
        using var factory = new AccountsTestFactory();
        using var client = factory.CreateClient();
        using var request = new HttpRequestMessage(HttpMethod.Get, "/api/me");
        request.Headers.Add("Origin", DevClientOrigin);
        request.Headers.Add("Test-User", Guid.NewGuid().ToString());

        using var response = await client.SendAsync(request);

        Assert.AreEqual(HttpStatusCode.OK, response.StatusCode);
        Assert.AreEqual(DevClientOrigin, Header(response, "Access-Control-Allow-Origin"));
        Assert.AreEqual("true", Header(response, "Access-Control-Allow-Credentials"));
    }

    [TestMethod]
    public async Task AllowedOrigin_AnonymousMe_401IsStillReadableByTheClient()
    {
        // The signed-out probe must be readable too, or the browser reports a
        // CORS failure instead of the 401 the client treats as "anonymous".
        using var factory = new AccountsTestFactory();
        using var client = factory.CreateClient();
        using var request = new HttpRequestMessage(HttpMethod.Get, "/api/me");
        request.Headers.Add("Origin", DevClientOrigin);

        using var response = await client.SendAsync(request);

        Assert.AreEqual(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.AreEqual(DevClientOrigin, Header(response, "Access-Control-Allow-Origin"));
        Assert.AreEqual("true", Header(response, "Access-Control-Allow-Credentials"));
    }

    [TestMethod]
    public async Task AllowedOrigin_PreflightForJsonPut_GetsAllowCredentials()
    {
        // PUT /api/me/favorites with a JSON body is preflighted.
        using var factory = new AccountsTestFactory();
        using var client = factory.CreateClient();
        using var request = new HttpRequestMessage(HttpMethod.Options, "/api/me/favorites");
        request.Headers.Add("Origin", DevClientOrigin);
        request.Headers.Add("Access-Control-Request-Method", "PUT");
        request.Headers.Add("Access-Control-Request-Headers", "content-type");

        using var response = await client.SendAsync(request);

        Assert.AreEqual(HttpStatusCode.NoContent, response.StatusCode);
        Assert.AreEqual(DevClientOrigin, Header(response, "Access-Control-Allow-Origin"));
        Assert.AreEqual("true", Header(response, "Access-Control-Allow-Credentials"));
        Assert.AreEqual("PUT", Header(response, "Access-Control-Allow-Methods"));
    }

    [TestMethod]
    public async Task UnlistedOrigin_GetsNoCorsHeaders()
    {
        using var factory = new AccountsTestFactory();
        using var client = factory.CreateClient();
        using var request = new HttpRequestMessage(HttpMethod.Get, "/api/me");
        request.Headers.Add("Origin", "https://evil.example");
        request.Headers.Add("Test-User", Guid.NewGuid().ToString());

        using var response = await client.SendAsync(request);

        Assert.IsNull(Header(response, "Access-Control-Allow-Origin"));
        Assert.IsNull(Header(response, "Access-Control-Allow-Credentials"));
    }

    [TestMethod]
    public async Task SameOriginRequest_WithoutOriginHeader_GetsNoCorsHeaders()
    {
        // Production: the API serves the SPA, so requests carry no cross-origin
        // Origin header and the CORS policy must stay out of the way.
        using var factory = new AccountsTestFactory();
        using var client = factory.CreateClient();
        using var request = new HttpRequestMessage(HttpMethod.Get, "/api/me");
        request.Headers.Add("Test-User", Guid.NewGuid().ToString());

        using var response = await client.SendAsync(request);

        Assert.AreEqual(HttpStatusCode.OK, response.StatusCode);
        Assert.IsNull(Header(response, "Access-Control-Allow-Origin"));
        Assert.IsNull(Header(response, "Access-Control-Allow-Credentials"));
    }

    [TestMethod]
    public async Task ConfiguredOrigins_ReplaceTheDefaults_AndGetCredentials()
    {
        using var factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
            builder.UseSetting("Cors:AllowedOrigins:0", "https://client.example"));
        using var client = factory.CreateClient();

        using var configured = new HttpRequestMessage(HttpMethod.Get, "/healthz");
        configured.Headers.Add("Origin", "https://client.example");
        using var configuredResponse = await client.SendAsync(configured);
        Assert.AreEqual("https://client.example", Header(configuredResponse, "Access-Control-Allow-Origin"));
        Assert.AreEqual("true", Header(configuredResponse, "Access-Control-Allow-Credentials"));

        using var dev = new HttpRequestMessage(HttpMethod.Get, "/healthz");
        dev.Headers.Add("Origin", DevClientOrigin);
        using var devResponse = await client.SendAsync(dev);
        Assert.IsNull(Header(devResponse, "Access-Control-Allow-Origin"));
        Assert.IsNull(Header(devResponse, "Access-Control-Allow-Credentials"));
    }

    [TestMethod]
    public async Task WildcardOrigin_StaysCredentialless_InsteadOfFailingEveryRequest()
    {
        // A wildcard origin combined with credentials is rejected by the CORS
        // policy builder (it throws), so a "*" entry must keep working the way
        // it did before credentials were allowed: any origin, no credentials.
        using var factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
            builder.UseSetting("Cors:AllowedOrigins:0", "*"));
        using var client = factory.CreateClient();
        using var request = new HttpRequestMessage(HttpMethod.Get, "/healthz");
        request.Headers.Add("Origin", "https://anywhere.example");

        using var response = await client.SendAsync(request);

        Assert.AreEqual(HttpStatusCode.OK, response.StatusCode);
        Assert.AreEqual("*", Header(response, "Access-Control-Allow-Origin"));
        Assert.IsNull(Header(response, "Access-Control-Allow-Credentials"));
    }
}
