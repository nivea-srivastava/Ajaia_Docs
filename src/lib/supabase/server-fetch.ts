import http from "node:http";
import https from "node:https";

const NULL_BODY_STATUSES = new Set([204, 205, 304]);

async function toBuffer(body: BodyInit | null | undefined): Promise<Buffer | undefined> {
  if (body == null) return undefined;
  if (typeof body === "string") return Buffer.from(body);
  if (body instanceof ArrayBuffer) return Buffer.from(body);
  if (ArrayBuffer.isView(body)) {
    return Buffer.from(body.buffer, body.byteOffset, body.byteLength);
  }
  if (body instanceof URLSearchParams) return Buffer.from(body.toString());
  if (body instanceof Blob) return Buffer.from(await body.arrayBuffer());
  const text = await new Response(body).text();
  return Buffer.from(text);
}

export async function serverFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const url =
    typeof input === "string"
      ? new URL(input)
      : input instanceof URL
        ? input
        : new URL(input.url);

  const method = (
    init?.method ??
    (input instanceof Request ? input.method : "GET")
  ).toUpperCase();

  const headers = new Headers(
    input instanceof Request ? input.headers : undefined,
  );
  if (init?.headers) {
    new Headers(init.headers).forEach((value, key) => {
      headers.set(key, value);
    });
  }

  const rawBody =
    init?.body !== undefined
      ? init.body
      : input instanceof Request && method !== "GET" && method !== "HEAD"
        ? await input.clone().arrayBuffer()
        : undefined;

  const bodyBuffer = await toBuffer(rawBody);
  const outgoingHeaders: Record<string, string> = {};
  headers.forEach((value, key) => {
    outgoingHeaders[key] = value;
  });
  if (bodyBuffer && !outgoingHeaders["content-length"]) {
    outgoingHeaders["content-length"] = String(bodyBuffer.byteLength);
  }

  const transport = url.protocol === "http:" ? http : https;

  return new Promise<Response>((resolve, reject) => {
    const req = transport.request(
      url,
      {
        method,
        headers: outgoingHeaders,
        timeout: 20000,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () => {
          const status = res.statusCode ?? 500;
          const responseHeaders = new Headers();
          for (const [key, val] of Object.entries(res.headers)) {
            if (Array.isArray(val)) {
              for (const item of val) responseHeaders.append(key, item);
            } else if (typeof val === "string") {
              responseHeaders.set(key, val);
            }
          }

          const rawBytes = Buffer.concat(chunks);
          const responseBody =
            NULL_BODY_STATUSES.has(status) || method === "HEAD"
              ? null
              : rawBytes;

          resolve(
            new Response(responseBody, {
              status,
              statusText: res.statusMessage ?? "",
              headers: responseHeaders,
            }),
          );
        });
      },
    );

    if (init?.signal) {
      if (init.signal.aborted) {
        req.destroy(new Error("Request aborted"));
        return;
      }
      init.signal.addEventListener(
        "abort",
        () => req.destroy(new Error("Request aborted")),
        { once: true },
      );
    }

    req.on("timeout", () => {
      req.destroy(new Error("Supabase request timed out"));
    });
    req.on("error", reject);

    if (bodyBuffer) {
      req.write(bodyBuffer);
    }
    req.end();
  });
}
