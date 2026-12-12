import axios from "axios";
import { API_URL } from "../../services/api";

export async function panelApi(path, { method = "GET", body, signal, binary } = {}) {
  try {
    const response = await axios({
      url: API_URL + "/provincial" + path, method, data: body, signal,
      responseType: binary ? "blob" : "json",
    });
    if (!binary) return response.data.data;
    const disposition = response.headers["content-disposition"] ?? "";
    const encoded = /filename\*=UTF-8''([^;]+)/i.exec(disposition)?.[1];
    const filename = encoded ? decodeURIComponent(encoded) : /filename="([^"]+)"/i.exec(disposition)?.[1];
    return { blob: response.data, filename };
  } catch (error) {
    const value = error.response?.data;
    const message = typeof value?.error === "string" ? value.error : value?.error?.message;
    throw new Error(message || (binary ? "Rapor indirilemedi." : error.message));
  }
}
