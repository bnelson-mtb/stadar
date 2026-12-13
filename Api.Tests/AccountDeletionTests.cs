using System.Net;
using System.Net.Http.Json;
using Api.Data;
using Microsoft.Extensions.DependencyInjection;

namespace Api.Tests;

// DELETE /api/me removes the account and everything stored with it (Google
// Play's account-deletion requirement), and a session whose account is gone
// can't keep using the account endpoints.
[TestClass]
public class AccountDeletionTests
{
    private static HttpClient ClientFor(AccountsTestFactory factory, string? userId)
    {
        if (userId is not null) factory.SeedUser(userId);
        var client = factory.CreateClient();
        if (userId is not null) client.DefaultRequestHeaders.Add("Test-User", userId);
        return client;
    }

    private static object SavedRecord(string eventId) =>
        new { @event = new { id = eventId, name = "Jazz vs Nuggets" }, savedAt = "2026-12-09T00:00:00.000Z" };

    private static async Task FillAccount(HttpClient client, string eventId = "evt-1")
    {
        using var favorites = await client.PutAsJsonAsync("/api/me/favorites", new[] { "Utah Jazz", "Utah Mammoth" });
        Assert.AreEqual(HttpStatusCode.OK, favorites.StatusCode);
        using var saved = await client.PutAsJsonAsync("/api/me/saved", new[] { SavedRecord(eventId) });
        Assert.AreEqual(HttpStatusCode.OK, saved.StatusCode);
    }

    private static (int users, int favorites, int saved) RowsFor(AccountsTestFactory factory, string userId)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var id = Guid.Parse(userId);
        return (
            db.Users.Count(u => u.Id == id),
            db.Favorites.Count(f => f.UserId == id),
            db.SavedEvents.Count(s => s.UserId == id));
    }

    private static bool ClearsSessionCookie(HttpResponseMessage response) =>
        response.Headers.TryGetValues("Set-Cookie", out var cookies)
        && cookies.Any(c => c.StartsWith(".AspNetCore.Cookies=;") && c.Contains("expires=Thu, 01 Jan 1970"));

    [TestMethod]
    public async Task Delete_Anonymous_Returns401()
    {
        using var factory = new AccountsTestFactory();
        using var client = ClientFor(factory, null);

        using var response = await client.DeleteAsync("/api/me");
        Assert.AreEqual(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [TestMethod]
    public async Task Delete_RemovesTheUserTheirFavoritesAndSavedEvents()
    {
        var uid = Guid.NewGuid().ToString();
        using var factory = new AccountsTestFactory();
        using var client = ClientFor(factory, uid);
        await FillAccount(client);
        Assert.AreEqual((1, 2, 1), RowsFor(factory, uid));

        using var response = await client.DeleteAsync("/api/me");

        Assert.AreEqual(HttpStatusCode.NoContent, response.StatusCode);
        Assert.AreEqual((0, 0, 0), RowsFor(factory, uid));
        Assert.IsTrue(ClearsSessionCookie(response), "deleting the account ends this session");
    }

    [TestMethod]
    public async Task Delete_LeavesOtherAccountsAlone()
    {
        var mine = Guid.NewGuid().ToString();
        var theirs = Guid.NewGuid().ToString();
        using var factory = new AccountsTestFactory();
        using var me = ClientFor(factory, mine);
        using var them = ClientFor(factory, theirs);
        await FillAccount(me, "evt-mine");
        await FillAccount(them, "evt-theirs");

        using var response = await me.DeleteAsync("/api/me");

        Assert.AreEqual(HttpStatusCode.NoContent, response.StatusCode);
        Assert.AreEqual((1, 2, 1), RowsFor(factory, theirs));
        var theirFavorites = await them.GetFromJsonAsync<string[]>("/api/me/favorites");
        Assert.AreEqual(2, theirFavorites!.Length);
    }

    [TestMethod]
    public async Task Delete_Twice_IsStill204()
    {
        var uid = Guid.NewGuid().ToString();
        using var factory = new AccountsTestFactory();
        using var client = ClientFor(factory, uid);

        using var first = await client.DeleteAsync("/api/me");
        using var second = await client.DeleteAsync("/api/me");

        Assert.AreEqual(HttpStatusCode.NoContent, first.StatusCode);
        Assert.AreEqual(HttpStatusCode.NoContent, second.StatusCode);
    }

    [TestMethod]
    public async Task AfterDelete_ASessionStillHoldingTheAccount_GetsSignedOut()
    {
        // Another device signed in to the same account: its session still
        // names the deleted user. Reads and writes answer 401 and clear the
        // cookie, so the client's follow-up /api/me sees it signed out.
        var uid = Guid.NewGuid().ToString();
        using var factory = new AccountsTestFactory();
        using var phone = ClientFor(factory, uid);
        using var laptop = ClientFor(factory, uid);
        await FillAccount(phone);

        using var deleted = await phone.DeleteAsync("/api/me");
        Assert.AreEqual(HttpStatusCode.NoContent, deleted.StatusCode);

        foreach (var path in new[] { "/api/me/favorites", "/api/me/saved" })
        {
            using var read = await laptop.GetAsync(path);
            Assert.AreEqual(HttpStatusCode.Unauthorized, read.StatusCode, path);
            Assert.IsTrue(ClearsSessionCookie(read), path);
        }

        using var write = await laptop.PutAsJsonAsync("/api/me/favorites", new[] { "Utah Jazz" });
        Assert.AreEqual(HttpStatusCode.Unauthorized, write.StatusCode);
        Assert.AreEqual((0, 0, 0), RowsFor(factory, uid), "a stale session can't recreate account data");
    }
}
