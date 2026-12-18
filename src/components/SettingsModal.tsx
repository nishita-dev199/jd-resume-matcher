"use client";

import React, { useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import type { AppSettings, BoardConfig } from "@/lib/types";

interface SettingsModalProps {
  settings: AppSettings;
  onClose: () => void;
  onSave: (patch: Partial<AppSettings>) => Promise<void>;
}

export function SettingsModal({ settings, onClose, onSave }: SettingsModalProps) {
  const [boards, setBoards] = useState<BoardConfig[]>(settings.customBoards);
  const [newProvider, setNewProvider] = useState<BoardConfig["provider"]>("greenhouse");
  const [newSlug, setNewSlug] = useState("");
  const [newName, setNewName] = useState("");

  const [smtpHost, setSmtpHost] = useState(settings.smtpHost);
  const [smtpPort, setSmtpPort] = useState(String(settings.smtpPort));
  const [smtpUser, setSmtpUser] = useState(settings.smtpUser);
  const [smtpPass, setSmtpPass] = useState(settings.smtpPass);
  const [geminiApiKey, setGeminiApiKey] = useState(settings.geminiApiKey);
  const [openaiApiKey, setOpenaiApiKey] = useState(settings.openaiApiKey);
  const [maxAuto, setMaxAuto] = useState(String(settings.maxAutoApplyPerRun));
  const [saving, setSaving] = useState(false);

  const addBoard = () => {
    const slug = newSlug.trim().toLowerCase();
    if (!slug) return;
    const name = newName.trim() || slug.charAt(0).toUpperCase() + slug.slice(1);
    setBoards((prev) => [...prev, { provider: newProvider, slug, name }]);
    setNewSlug("");
    setNewName("");
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-900/50 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-[28px] bg-white p-6 shadow-2xl space-y-5 max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="font-serif text-3xl text-neutral-900">Autopilot Settings</h3>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full border border-neutral-200 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3">
          <h4 className="text-sm font-bold text-neutral-800">
            Startup ATS Boards (Greenhouse / Lever / Ashby)
          </h4>
          <div className="flex flex-wrap gap-2">
            {boards.map((b, i) => (
              <span
                key={`${b.provider}-${b.slug}-${i}`}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-neutral-100 text-xs font-semibold"
              >
                <span className="uppercase text-[10px] text-neutral-500">{b.provider}</span>
                <span>{b.name}</span>
                <button
                  type="button"
                  onClick={() => setBoards((prev) => prev.filter((_, idx) => idx !== i))}
                  className="text-neutral-400 hover:text-rose-600"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </span>
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            <select
              value={newProvider}
              onChange={(e) => setNewProvider(e.target.value as BoardConfig["provider"])}
              className="h-10 px-3 rounded-xl border border-neutral-200 text-sm bg-white"
            >
              <option value="greenhouse">Greenhouse</option>
              <option value="ashby">Ashby</option>
              <option value="lever">Lever</option>
            </select>
            <input
              value={newSlug}
              onChange={(e) => setNewSlug(e.target.value)}
              placeholder="Board slug (e.g. figma, linear)"
              className="h-10 px-3 rounded-xl border border-neutral-200 text-sm flex-1 min-w-[140px]"
            />
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Display name"
              className="h-10 px-3 rounded-xl border border-neutral-200 text-sm w-36"
            />
            <button
              type="button"
              onClick={addBoard}
              className="h-10 px-4 rounded-xl bg-neutral-900 text-white text-sm font-semibold inline-flex items-center gap-1"
            >
              <Plus className="w-4 h-4" /> Add
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-neutral-200">
          <div className="sm:col-span-2 text-sm font-bold text-neutral-800">
            SMTP / Gmail App Password (optional, for Email Auto-Apply)
          </div>
          <input
            value={smtpHost}
            onChange={(e) => setSmtpHost(e.target.value)}
            placeholder="SMTP Host (smtp.gmail.com)"
            className="h-10 px-3 rounded-xl border border-neutral-200 text-sm"
          />
          <input
            value={smtpPort}
            onChange={(e) => setSmtpPort(e.target.value)}
            placeholder="Port (465)"
            className="h-10 px-3 rounded-xl border border-neutral-200 text-sm"
          />
          <input
            value={smtpUser}
            onChange={(e) => setSmtpUser(e.target.value)}
            placeholder="Gmail / SMTP email"
            className="h-10 px-3 rounded-xl border border-neutral-200 text-sm"
          />
          <input
            type="password"
            value={smtpPass}
            onChange={(e) => setSmtpPass(e.target.value)}
            placeholder="App Password"
            className="h-10 px-3 rounded-xl border border-neutral-200 text-sm"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-neutral-200">
          <div className="sm:col-span-2 text-sm font-bold text-neutral-800">
            Optional AI Enhancement & Safety Cap
          </div>
          <input
            type="password"
            value={geminiApiKey}
            onChange={(e) => setGeminiApiKey(e.target.value)}
            placeholder="Gemini API Key (optional)"
            className="h-10 px-3 rounded-xl border border-neutral-200 text-sm"
          />
          <input
            type="password"
            value={openaiApiKey}
            onChange={(e) => setOpenaiApiKey(e.target.value)}
            placeholder="OpenAI API Key (optional)"
            className="h-10 px-3 rounded-xl border border-neutral-200 text-sm"
          />
          <label className="text-xs font-semibold text-neutral-600 sm:col-span-2">
            Max auto-applies per scan run
            <input
              type="number"
              min={1}
              max={25}
              value={maxAuto}
              onChange={(e) => setMaxAuto(e.target.value)}
              className="mt-1 w-28 ml-3 h-9 px-3 rounded-xl border border-neutral-200 text-sm"
            />
          </label>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            disabled={saving}
            onClick={async () => {
              setSaving(true);
              await onSave({
                customBoards: boards,
                smtpHost,
                smtpPort: Number(smtpPort) || 465,
                smtpUser,
                smtpPass,
                smtpFrom: smtpUser,
                geminiApiKey,
                openaiApiKey,
                maxAutoApplyPerRun: Math.max(1, Math.min(25, Number(maxAuto) || 5)),
              });
              setSaving(false);
              onClose();
            }}
            className="h-11 px-6 rounded-xl bg-rose-500 text-white text-sm font-bold hover:bg-neutral-900"
          >
            {saving ? "Saving..." : "Save Settings"}
          </button>
        </div>
      </div>
    </div>
  );
}
