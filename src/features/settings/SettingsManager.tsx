"use client";

import { useEffect, useState } from "react";
import { RichTextEditor } from "@/components/RichTextEditor";

interface UserRow {
  id: number;
  username: string;
  name: string;
  role: "admin" | "staff";
}

export function SettingsManager() {
  const [storeName, setStoreName] = useState("Toko Kemeja Alisan");
  const [brandColor, setBrandColor] = useState("#2A2B2D");
  const [address, setAddress] = useState("");
  const [contact, setContact] = useState("");
  const [email, setEmail] = useState("");
  const [paymentInfo, setPaymentInfo] = useState("");
  const [users, setUsers] = useState<UserRow[]>([]);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  // Add user form
  const [newUsername, setNewUsername] = useState("");
  const [newName, setNewName] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState<"admin" | "staff">("staff");

  async function loadAll() {
    const [setRes, usrRes] = await Promise.all([
      fetch("/api/settings"),
      fetch("/api/users"),
    ]);
    if (setRes.ok) {
      const d = await setRes.json();
      if (d.data) {
        setStoreName(d.data.storeName || "");
        setBrandColor(d.data.brandColor || "#2A2B2D");
        setAddress(d.data.address || "");
        setContact(d.data.contact || "");
        setEmail(d.data.email || "");
        setPaymentInfo(d.data.paymentInfo || "");
      }
    }
    if (usrRes.ok) {
      const d = await usrRes.json();
      setUsers(d.data || []);
    }
  }

  useEffect(() => {
    let active = true;
    Promise.all([fetch("/api/settings"), fetch("/api/users")]).then(
      async ([setRes, usrRes]) => {
        if (!active) return;
        if (setRes.ok) {
          const d = await setRes.json();
          if (d.data) {
            setStoreName(d.data.storeName || "");
            setBrandColor(d.data.brandColor || "#2A2B2D");
            setAddress(d.data.address || "");
            setContact(d.data.contact || "");
            setEmail(d.data.email || "");
            setPaymentInfo(d.data.paymentInfo || "");
          }
        }
        if (usrRes.ok) {
          const d = await usrRes.json();
          setUsers(d.data || []);
        }
      }
    );
    return () => {
      active = false;
    };
  }, []);

  async function handleSaveSettings() {
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storeName,
          brandColor,
          address,
          contact,
          email,
          paymentInfo,
        }),
      });
      if (!res.ok) {
        setFeedback({ type: "err", text: "Gagal menyimpan pengaturan." });
        return;
      }
      setFeedback({ type: "ok", text: "Pengaturan toko berhasil disimpan." });
    } finally {
      setSaving(false);
    }
  }

  async function handleAddUser() {
    setFeedback(null);
    const res = await fetch("/api/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: newUsername,
        name: newName,
        password: newPassword,
        role: newRole,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({ type: "err", text: data.error || "Gagal menambah user." });
      return;
    }

    setNewUsername("");
    setNewName("");
    setNewPassword("");
    setNewRole("staff");
    setFeedback({ type: "ok", text: "User baru berhasil ditambahkan." });
    await loadAll();
  }

  async function handleDeleteUser(u: UserRow) {
    if (!window.confirm(`Hapus akun ${u.name} (${u.username})?`)) return;
    const res = await fetch(`/api/users?id=${u.id}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({ type: "err", text: data.error || "Gagal menghapus user." });
      return;
    }
    setUsers((prev) => prev.filter((x) => x.id !== u.id));
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-gray-900">
          Pengaturan Toko & Akun
        </h1>
        <p className="text-sm text-gray-600 mt-0.5">
          Atur identitas toko untuk cetak invoice serta kelola akun Admin dan Staff.
        </p>
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-lg px-4 py-3 text-sm border ${
            feedback.type === "ok"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Pengaturan Toko */}
      <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-4">
        <h2 className="text-base font-bold text-gray-900 border-b border-gray-200 pb-3">
          Identitas Toko & Invoice
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold uppercase text-gray-600 mb-1.5">
              Nama Toko
            </label>
            <input
              type="text"
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
              className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase text-gray-600 mb-1.5">
              Warna Tema PDF Invoice
            </label>
            <div className="flex items-center gap-3">
              <input
                type="color"
                value={brandColor}
                onChange={(e) => setBrandColor(e.target.value)}
                className="h-11 w-16 rounded border border-gray-300 cursor-pointer"
              />
              <span className="text-xs font-mono text-gray-600">
                {brandColor}
              </span>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase text-gray-600 mb-1.5">
              Kontak (WA / Telepon)
            </label>
            <input
              type="text"
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase text-gray-600 mb-1.5">
              Email
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold uppercase text-gray-600 mb-1.5">
              Alamat Toko (bisa tekan Enter untuk baris baru)
            </label>
            <textarea
              rows={3}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full rounded-lg border border-gray-300 p-3 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label
              htmlFor="payment-info-editor"
              className="block text-xs font-semibold uppercase text-gray-600 mb-1.5"
            >
              Info Rekening & Disclaimer Footer Invoice
            </label>
            <RichTextEditor
              id="payment-info-editor"
              value={paymentInfo}
              onChange={setPaymentInfo}
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            disabled={saving}
            onClick={handleSaveSettings}
            className="min-h-[44px] px-5 rounded-lg bg-[#2A2B2D] hover:bg-[#162C48] disabled:opacity-60 text-white text-sm font-semibold"
          >
            {saving ? "Menyimpan..." : "Simpan Pengaturan Toko"}
          </button>
        </div>
      </div>

      {/* Manajemen User */}
      <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-5">
        <div>
          <h2 className="text-base font-bold text-gray-900">
            Manajemen User (Admin & Staff)
          </h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Staff dapat mengelola Invoice dan Stok, tetapi tidak dapat mengakses Cashflow.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end bg-gray-50 p-4 rounded-xl border border-gray-200">
          <div>
            <label className="block text-[11px] font-semibold uppercase text-gray-600 mb-1">
              Username
            </label>
            <input
              type="text"
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value)}
              placeholder="staff2"
              className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm bg-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold uppercase text-gray-600 mb-1">
              Nama Lengkap
            </label>
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Nama Staff"
              className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm bg-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold uppercase text-gray-600 mb-1">
              Password
            </label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Min. 6 karakter"
              className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm bg-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold uppercase text-gray-600 mb-1">
              Role
            </label>
            <select
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as "admin" | "staff")}
              className="w-full min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm bg-white"
            >
              <option value="staff">Staff</option>
              <option value="admin">Admin</option>
            </select>
          </div>
          <button
            type="button"
            onClick={handleAddUser}
            className="min-h-[44px] px-4 rounded-lg bg-[#2A2B2D] hover:bg-[#162C48] text-white text-sm font-semibold"
          >
            + Tambah User
          </button>
        </div>

        <div className="divide-y divide-gray-100">
          {users.map((u) => (
            <div
              key={u.id}
              className="py-3 flex items-center justify-between gap-3"
            >
              <div>
                <p className="text-sm font-semibold text-gray-900">
                  {u.name}{" "}
                  <span className="text-xs font-normal text-gray-500">
                    (@{u.username})
                  </span>
                </p>
                <span className="inline-block text-[11px] font-semibold uppercase px-2 py-0.5 rounded bg-gray-100 text-gray-700 mt-0.5">
                  {u.role}
                </span>
              </div>
              <button
                type="button"
                onClick={() => handleDeleteUser(u)}
                className="min-h-[38px] px-3 rounded-lg border border-rose-200 text-xs font-semibold text-rose-700 hover:bg-rose-50"
              >
                Hapus
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
