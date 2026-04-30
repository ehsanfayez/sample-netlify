// netlify/edge-functions/proxy.js

// Read upstream URL from environment variables.
// Fallback value is only a placeholder and should be overridden in Netlify.
const UPSTREAM_SERVICE_ROOT =
  Netlify.env.get("UPSTREAM_SERVICE_ROOT") || "https://your-backend-server.com";

export default async function relayRequest(incomingRequest, executionContext) {
  void executionContext;
  try {
    const incomingUrl = new URL(incomingRequest.url);
    // Keep the original path + query string
    const forwardPathWithQuery = incomingUrl.pathname + incomingUrl.search;
    const upstreamEndpoint = new URL(forwardPathWithQuery, UPSTREAM_SERVICE_ROOT).toString();

    // Copy headers from the incoming request
    const forwardedHeaders = new Headers(incomingRequest.headers);
    forwardedHeaders.delete("host");
    forwardedHeaders.delete("x-forwarded-proto");
    forwardedHeaders.delete("x-forwarded-host");

    // Build the request to your backend – the body is streamed directly
    const upstreamFetchRequest = new Request(upstreamEndpoint, {
      method: incomingRequest.method,
      headers: forwardedHeaders,
      body: incomingRequest.body, // ReadableStream, no buffering
      redirect: "manual",
    });

    // Forward the request
    const upstreamFetchResponse = await fetch(upstreamFetchRequest);

    // Prepare response headers, drop hop‑by‑hop headers
    const relayResponseHeaders = new Headers();
    for (const [headerName, headerValue] of upstreamFetchResponse.headers.entries()) {
      if (!["transfer-encoding", "connection", "keep-alive"].includes(headerName.toLowerCase())) {
        relayResponseHeaders.set(headerName, headerValue);
      }
    }

    // Return the upstream response, its body remains a ReadableStream
    return new Response(upstreamFetchResponse.body, {
      status: upstreamFetchResponse.status,
      statusText: upstreamFetchResponse.statusText,
      headers: relayResponseHeaders,
    });
  } catch (caughtError) {
    console.error("Proxy error:", caughtError);
    return new Response(`Proxy Error: ${caughtError.message}`, { status: 502 });
  }
}
