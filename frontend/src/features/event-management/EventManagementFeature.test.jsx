import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import EventManagementFeature from "./EventManagementFeature";
import { apiClient } from "../../services/client";
import { getVolunteers } from "../../services/api";
import { createEvent, getEventOptions } from "./services/eventApi";

let mockRole = "ADMIN";
jest.mock("../auth/AuthProvider", () => ({ useAuth: () => ({ user: { name: "Test", role: mockRole } }) }));
jest.mock("../stk/StkLayout", () => ({ children }) => <div data-testid="stk-layout">{children}</div>);
jest.mock("../../components/Sidebar", () => () => <aside>Menü</aside>);
jest.mock("../../components/Navbar", () => () => <nav>Kullanıcı</nav>);
jest.mock("../../services/client", () => ({ apiClient: { get: jest.fn(), patch: jest.fn(), post: jest.fn() } }));
jest.mock("../../services/api", () => ({ getVolunteers: jest.fn() }));
jest.mock("./services/eventApi", () => ({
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

describe("EventManagementFeature", () => {
  let participantsResponse;

  beforeEach(() => {
    jest.clearAllMocks();
    mockRole = "ADMIN";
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

  it("loads options and saves a valid event", async () => {
    render(<EventManagementFeature />);
    fireEvent.click(screen.getByRole("button", { name: "Yeni etkinlik" }));

    expect(await screen.findByText("Genel")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Etkinlik Adı *"), { target: { value: "Gönüllü Buluşması" } });
    fireEvent.click(screen.getByRole("button", { name: "Kaydet" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("adresini girin");
    expect(createEvent).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Etkinlik Adresi *"), { target: { value: "İstanbul" } });
    fireEvent.click(screen.getByRole("button", { name: "Kaydet" }));

    await waitFor(() => expect(createEvent).toHaveBeenCalledTimes(1));
    expect(createEvent).toHaveBeenCalledWith(expect.objectContaining({
      name: "Gönüllü Buluşması",
      slug: "gonullu-bulusmasi",
      groupIds: ["group-1"],
    }));
    expect(await screen.findByRole("alert")).toHaveTextContent("başarıyla kaydedildi");
    expect(await screen.findByRole("heading", { name: "Kayıtlı Etkinlikler" })).toBeInTheDocument();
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
    render(<EventManagementFeature />);
    fireEvent.click(await screen.findByRole("button", { name: "Sahil Temizliği" }));
    const dialog = within(screen.getByRole("dialog"));
    expect(await dialog.findByRole("link", { name: "Ayşe Kaya" })).toHaveAttribute("href", "#profile/7");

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

  it("keeps the shared menu for other staff roles", async () => {
    mockRole = "COORDINATOR";
    render(<EventManagementFeature />);
    expect(await screen.findByLabelText("Sahil Temizliği durumu")).toBeInTheDocument();
    expect(screen.getByText("Menü")).toBeInTheDocument();
    expect(screen.queryByTestId("stk-layout")).not.toBeInTheDocument();
  });
});
