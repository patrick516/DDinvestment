// Where the backend lives. Opened from a phone on the same Wi-Fi, the host adjusts by itself.
// VITE_API_URL can override it later for the live server.
export const API_URL: string =
  import.meta.env.VITE_API_URL ?? `http://${window.location.hostname}:5000`;

const TOKEN_KEY = "dk_token";
export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (token: string) =>
  localStorage.setItem(TOKEN_KEY, token);
export const clearToken = () => localStorage.removeItem(TOKEN_KEY);

export const imageUrl = (path?: string) => {
  if (!path) return "";
  // A Cloudinary photo is a full address. Ask for a smaller, lighter copy so it loads fast on phones
  if (path.includes("res.cloudinary.com"))
    return path.replace("/upload/", "/upload/f_auto,q_auto,w_600/");
  return API_URL + path;
};

// Calls the backend. T is the type of the answer we expect
export async function api<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  const token = getToken();

  if (token) headers.set("Authorization", `Bearer ${token}`);

  if (options.body && !(options.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  let res: Response;
  try {
    res = await fetch(`${API_URL}/api${path}`, { ...options, headers });
  } catch {
    throw new Error("No connection. Please check your internet.");
  }
  const data = await res.json().catch(() => ({}));

  if (res.status === 401 && token) {
    clearToken();
    window.location.href = "/login";
  }

  if (!res.ok) throw new Error(data.message || "Something went wrong");
  return data as T;
}

export async function apiBlob(path: string): Promise<Blob> {
  const token = getToken();
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api${path}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
  } catch {
    throw new Error("No connection. Please check your internet.");
  }
  // On an error the backend sends a JSON message instead of a file
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.message || "Could not create the report");
  }
  return res.blob();
}
