export class ApiRequestError extends Error {
  constructor(message, { code = "API_ERROR", status = null } = {}) {
    super(message);
    this.name = "ApiRequestError";
    this.code = code;
    this.status = status;
  }
}

const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/+$/, "");

export function apiUrl(path) {
  return `${apiBaseUrl}${path.startsWith("/") ? path : `/${path}`}`;
}

export async function apiRequest(path, options = {}) {
  const { body, headers = {}, ...requestOptions } = options;
  let response;

  try {
    response = await fetch(apiUrl(path), {
      ...requestOptions,
      headers: {
        Accept: "application/json",
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        ...headers,
      },
      body: body === undefined
        ? undefined
        : typeof body === "string"
          ? body
          : JSON.stringify(body),
    });
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new ApiRequestError(
      "Could not reach the interview service. Check the API connection and try again.",
      { code: "NETWORK_ERROR" },
    );
  }

  const responseText = await response.text();
  let payload;
  try {
    payload = responseText ? JSON.parse(responseText) : null;
  } catch {
    throw new ApiRequestError(
      "The interview service returned an unreadable response.",
      { code: "INVALID_API_RESPONSE", status: response.status },
    );
  }

  if (!response.ok || payload?.success === false) {
    throw new ApiRequestError(
      payload?.error?.message ?? `The interview service returned ${response.status}.`,
      {
        code: payload?.error?.code ?? "API_ERROR",
        status: response.status,
      },
    );
  }

  return payload?.data;
}
