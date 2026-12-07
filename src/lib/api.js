import { supabase } from "./supabase.js";

const apiBaseUrl = import.meta.env.VITE_API_URL || "/api";

export async function apiRequest(path, options = {}) {
  if (!supabase) {
    throw new Error("Supabase тохируулаагүй байна. .env файлаа шалгана уу.");
  }

  const { data, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw sessionError;
  if (!data.session) throw new Error("Үргэлжлүүлэхийн тулд нэвтэрнэ үү.");

  const response = await fetch(`${apiBaseUrl}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${data.session.access_token}`,
      ...options.headers,
    },
  });

  if (!response.ok) {
    const result = await response.json().catch(() => null);
    throw new Error(result?.error || `Сервер хүсэлтийг боловсруулж чадсангүй (${response.status}).`);
  }
  if (response.status === 204) return null;
  return response.json();
}
