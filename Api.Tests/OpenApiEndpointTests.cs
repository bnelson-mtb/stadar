using System.Net;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Api.Tests;

// The OpenAPI document is a development aid only (Program.cs maps it inside
// IsDevelopment()). These pin both halves: it still generates after package
// bumps, and it is not served outside Development.
[TestClass]
public class OpenApiEndpointTests
{
    [TestMethod]
    public async Task Development_ServesTheGeneratedDocument()
    {
        using var factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
            builder.UseEnvironment("Development"));
        using var client = factory.CreateClient();

        using var response = await client.GetAsync("/openapi/v1.json");

        Assert.AreEqual(HttpStatusCode.OK, response.StatusCode);
        using var doc = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.IsTrue(doc.RootElement.GetProperty("openapi").GetString()!.StartsWith("3."));
        var paths = doc.RootElement.GetProperty("paths");
        Assert.IsTrue(paths.TryGetProperty("/api/games", out _));
        Assert.IsTrue(paths.TryGetProperty("/api/games/{id}", out _));
    }

    [TestMethod]
    public async Task OutsideDevelopment_TheDocumentIsNotServed()
    {
        using var factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
            builder.UseEnvironment("Production"));
        using var client = factory.CreateClient();

        using var response = await client.GetAsync("/openapi/v1.json");

        // Unmapped, so it falls through to the SPA fallback: 404 without a
        // built client, index.html with one — never the JSON document.
        Assert.AreNotEqual("application/json", response.Content.Headers.ContentType?.MediaType);
    }
}
