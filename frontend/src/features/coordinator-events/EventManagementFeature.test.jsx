import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import EventManagementFeature from "./EventManagementFeature";
import { apiClient } from "../../services/client";
import { getVolunteers } from "../../services/api";
import { createEvent, getEventOptions } from "../event-management/services/eventApi";
import { getEventDetails, saveEventDetails } from "./eventDetails";

jest.mock("../stk/StkLayout", () => ({ children }) => <div data-testid="stk-layout">{children}</div>);
jest.mock("../../services/client", () => ({ apiClient: { get: jest.fn(), patch: jest.fn(), post: jest.fn() } }));
jest.mock("../../services/api", () => ({ getVolunteers: jest.fn() }));
jest.mock("../event-management/services/eventApi", () => ({
  getEventOptions: jest.fn(),
  createEvent: jest.fn(),
  createEventGroup: jest.fn(),
  uploadEventPoster: jest.fn(),
  getEventApiErrorMessage: jest.fn(() => "Etkinlik API hatası"),
}));

const item = {
  id: "event-1", name: "Sahil Temizliği", type: "IN_PERSON", address: "İstanbul", status: "SCHEDULED", capacity: 40, timezone: "Europe/Istanbul",
  startsAt: "2026-12-20T07:00:00.000Z", endsAt: "2026-12-20T09:00:00.000Z", groups: [{ id: "group-1", name: "Genel", color: "#665cf6" }],
};

describe("Koordinatör EventManagementFeature", () => {
  let participantsResponse;

  beforeEach(() => {
    jest.clearAllMocks();
    window.localStorage.clear();
    participantsResponse = () => Promise.resolve({ data: { data: [{ id: 7, name: "Ayşe Kaya", city: "Bursa" }] } });
    apiClient.get.mockImplementation((path) => (path.endsWith("/participants")
      ? participantsResponse()
      : Promise.resolve({ data: { data: { items: [item], pagination: { page: 1, limit: 10, total: 1 } } } })));
    apiClient.patch.mockResolvedValue({});
    apiClient.post.mockResolvedValue({});
    getVolunteers.mockResolvedValue({ volunteers: [{ id: 9, name: "Deniz Ak", city: "İzmir" }] });
    getEventOptions.mockResolvedValue({
      groups: [{ id: "group-1", name: "Genel", color: "#665cf6", memberCount: 150 }],
      forms: [{ id: "form-1", title: "Katılım Formu", publishedVersion: 1 }],
    });
    createEvent.mockResolvedValue({ id: "event-2", name: "Gönüllü Buluşması" });
  });

  it("validates the new sections and saves an event with its preview details", async () => {
    render(<EventManagementFeature />);
    fireEvent.click(screen.getByRole("button", { name: "Yeni etkinlik" }));

    expect(await screen.findByText("Genel")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Etkinlik Adı *"), { target: { value: "Gönüllü Buluşması" } });
    fireEvent.click(screen.getByRole("button", { name: "Kaydet" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Etkinlik türünü seçin");
    expect(screen.getByLabelText("Etkinlik Türü *")).toHaveFocus();

    fireEvent.change(screen.getByLabelText("Etkinlik Türü *"), { target: { value: "Panel" } });
    fireEvent.click(screen.getByRole("button", { name: "Kaydet" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("mekânını seçin");

    fireEvent.click(screen.getByLabelText("Diğer"));
    fireEvent.click(screen.getByRole("button", { name: "Kaydet" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("adresini girin");
    fireEvent.click(screen.getByLabelText("Süleymaniye"));
    expect(screen.queryByLabelText("Adres *")).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Etkinlik Amacı *"), { target: { value: "Gönüllüleri tanıştırmak" } });
    fireEvent.change(screen.getByLabelText("Program Akışı *"), { target: { value: "10:00 Açılış" } });

    fireEvent.click(screen.getByRole("button", { name: "+ Kalem ekle" }));
    fireEvent.change(screen.getByLabelText("Teknik detay / açıklama"), { target: { value: "0,5 L" } });
    fireEvent.click(screen.getByRole("button", { name: "Kaydet" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("kaleminin adını girin");
    fireEvent.change(screen.getByLabelText("Kalem"), { target: { value: "Su" } });
    fireEvent.change(screen.getByLabelText("Miktar"), { target: { value: "50" } });

    fireEvent.click(screen.getByRole("button", { name: "+ Konuşmacı ekle" }));
    fireEvent.change(screen.getByLabelText("Ad Soyad"), { target: { value: "Dr. Örnek Konuk" } });
    fireEvent.change(screen.getByLabelText("Kurum"), { target: { value: "Örnek Vakfı" } });
    fireEvent.click(screen.getByLabelText("Fotoğraf Çekimi"));
    fireEvent.click(screen.getByLabelText(/Kurum dışı/));
    fireEvent.change(screen.getByLabelText("Kayıt Formu"), { target: { value: "form-1" } });
    fireEvent.click(screen.getByRole("button", { name: "Kaydet" }));

    await waitFor(() => expect(createEvent).toHaveBeenCalledTimes(1));
    const payload = createEvent.mock.calls[0][0];
    expect(payload).toEqual(expect.objectContaining({
      name: "Gönüllü Buluşması",
      type: "IN_PERSON",
      address: "Süleymaniye",
      description: "Gönüllüleri tanıştırmak",
      registrationFormId: "form-1",
      groupIds: ["group-1"],
    }));
    expect(payload.slug).toMatch(/^gonullu-bulusmasi-[a-z0-9]{5}$/);
    expect(getEventDetails("event-2")).toEqual({
      category: "Panel",
      program: "10:00 Açılış",
      scope: { internal: true, external: true },
      speakers: [{ name: "Dr. Örnek Konuk", organization: "Örnek Vakfı", title: "" }],
      services: ["Fotoğraf Çekimi"],
      purchases: [{ item: "Su", quantity: 50, unit: "Adet", note: "0,5 L" }],
    });
    expect(await screen.findByRole("alert")).toHaveTextContent("başarıyla kaydedildi");
    expect(await screen.findByRole("heading", { name: "Kayıtlı Etkinlikler" })).toBeInTheDocument();
  });

  it("sends no address or registration form when they do not apply", async () => {
    render(<EventManagementFeature />);
    fireEvent.click(screen.getByRole("button", { name: "Yeni etkinlik" }));
    expect(await screen.findByText("Genel")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Etkinlik Adı *"), { target: { value: "Çevrim İçi Eğitim" } });
    fireEvent.change(screen.getByLabelText("Etkinlik Türü *"), { target: { value: "Eğitim" } });
    fireEvent.click(screen.getByLabelText("Online"));
    expect(screen.queryByLabelText("Aksaray Binası")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Kayıt Formu")).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Etkinlik Amacı *"), { target: { value: "Yeni gönüllü eğitimi" } });
    fireEvent.change(screen.getByLabelText("Program Akışı *"), { target: { value: "20:00 Eğitim" } });
    fireEvent.click(screen.getByRole("button", { name: "Kaydet" }));

    await waitFor(() => expect(createEvent).toHaveBeenCalledTimes(1));
    expect(createEvent).toHaveBeenCalledWith(expect.objectContaining({ type: "ONLINE", address: null, registrationFormId: null }));
  });

  it("shows event time in the event's timezone, filters and changes status", async () => {
    render(<EventManagementFeature />);
    const status = await screen.findByLabelText("Sahil Temizliği durumu");
    expect(screen.getByText("10:00 – 12:00")).toBeInTheDocument();

    fireEvent.change(status, { target: { value: "COMPLETED" } });
    await waitFor(() => expect(apiClient.patch).toHaveBeenCalledWith("/events/event-1/status", { status: "COMPLETED" }));

    fireEvent.click(screen.getByRole("button", { name: "Tamamlanan" }));
    await waitFor(() => expect(apiClient.get).toHaveBeenCalledWith("/events", { params: { page: 1, limit: 10, status: "COMPLETED" } }));
    await waitFor(() => expect(screen.getByLabelText("Sahil Temizliği durumu")).toBeEnabled());
  });

  it("adds a volunteer by name and closes the dialog with Escape", async () => {
    saveEventDetails("event-1", {
      category: "Seminer", program: "10:00 Toplanma", scope: { internal: true, external: false },
      speakers: [], services: ["İkram (Çay, Kahve, Su)"], purchases: [{ item: "Çöp poşeti", quantity: 3, unit: "Paket", note: "" }],
    });
    render(<EventManagementFeature />);
    expect(await screen.findByText("Seminer · İstanbul")).toBeInTheDocument();
    fireEvent.click(await screen.findByRole("button", { name: "Sahil Temizliği" }));
    const dialog = within(screen.getByRole("dialog"));
    expect(await dialog.findByRole("link", { name: "Ayşe Kaya" })).toHaveAttribute("href", "#profile/7");
    expect(dialog.getByText("10:00 Toplanma")).toBeInTheDocument();
    expect(dialog.getByText("Kurum içi")).toBeInTheDocument();
    expect(dialog.getByText("3 Paket")).toBeInTheDocument();

    fireEvent.change(dialog.getByLabelText("Eklenecek gönüllü"), { target: { value: "Den" } });
    fireEvent.click(await dialog.findByRole("button", { name: /Deniz Ak.*Ekle/ }));
    await waitFor(() => expect(apiClient.post).toHaveBeenCalledWith("/events/event-1/participants", { volunteerId: 9 }));
    expect(await dialog.findByRole("link", { name: "Deniz Ak" })).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("keeps working when the server has no participant list", async () => {
    participantsResponse = () => Promise.reject({ response: { status: 404 } });
    render(<EventManagementFeature />);
    fireEvent.click(await screen.findByRole("button", { name: "Sahil Temizliği" }));
    expect(await screen.findByText(/bu sürümde listelenemiyor/)).toBeInTheDocument();
  });

  it("opens inside the STK panel layout", async () => {
    render(<EventManagementFeature />);
    expect(await screen.findByLabelText("Sahil Temizliği durumu")).toBeInTheDocument();
    expect(screen.getByTestId("stk-layout")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Etkinlik Yönetimi" })).toBeInTheDocument();
  });
});
