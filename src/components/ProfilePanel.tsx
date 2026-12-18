"use client";

import React, { useState } from "react";
import { Check, Edit3, FileText, Globe, Linkedin, Mail, Phone, Sparkles, Upload } from "lucide-react";
import type { CandidateProfile } from "@/lib/types";

interface ProfilePanelProps {
  profile: CandidateProfile | null;
  uploading: boolean;
  onUploadFile: (file: File) => Promise<void>;
  onPasteResume: (text: string) => Promise<void>;
  onUpdateProfile: (patch: Partial<CandidateProfile>) => Promise<void>;
}

export function ProfilePanel({
  profile,
  uploading,
  onUploadFile,
  onPasteResume,
  onUpdateProfile,
}: ProfilePanelProps) {
  const [pasteMode, setPasteMode] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [editing, setEditing] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  const [fullName, setFullName] = useState(profile?.fullName ?? "");
  const [email, setEmail] = useState(profile?.email ?? "");
  const [phone, setPhone] = useState(profile?.phone ?? "");
  const [linkedinUrl, setLinkedinUrl] = useState(profile?.linkedinUrl ?? "");
  const [githubUrl, setGithubUrl] = useState(profile?.githubUrl ?? "");
  const [skillsText, setSkillsText] = useState(profile?.skills.join(", ") ?? "");

  const syncForm = () => {
    if (!profile) return;
    setFullName(profile.fullName);
    setEmail(profile.email);
    setPhone(profile.phone);
    setLinkedinUrl(profile.linkedinUrl);
    setGithubUrl(profile.githubUrl);
    setSkillsText(profile.skills.join(", "));
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    const skills = skillsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    await onUpdateProfile({ fullName, email, phone, linkedinUrl, githubUrl, skills });
    setEditing(false);
  };

  return (
    <section
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={async (e) => {
        e.preventDefault();
        setDragOver(false);
        const f = e.dataTransfer.files?.[0];
        if (f) await onUploadFile(f);
      }}
      className={`rounded-[28px] bg-white border transition-all p-5 sm:p-7 shadow-[0_20px_60px_rgba(23,23,23,0.08)] ${
        dragOver ? "border-rose-500 ring-4 ring-rose-100" : "border-neutral-200"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-3">
          <span className="flex items-center justify-center w-11 h-11 rounded-2xl bg-sky-500 text-white shadow-[0_8px_18px_-6px_#0ea5e9]">
            <FileText className="w-5 h-5" />
          </span>
          <div>
            <h2 className="text-[19px] font-bold text-neutral-900 leading-tight">
              {profile ? `Resume loaded: ${profile.fullName}` : "1. Give me your resume"}
            </h2>
            <p className="text-sm text-neutral-500">
              {profile
                ? `${profile.resumeFileName} · ${profile.skills.length} skills extracted`
                : "Drop a PDF / TXT / MD resume or paste your resume text"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="cursor-pointer inline-flex items-center gap-2 h-10 px-4 rounded-full bg-rose-500 text-white text-sm font-semibold hover:bg-neutral-900 transition-colors">
            <Upload className="w-4 h-4" />
            <span>{uploading ? "Reading..." : profile ? "Replace PDF" : "Upload Resume"}</span>
            <input
              type="file"
              accept=".pdf,.txt,.md,application/pdf,text/plain"
              className="hidden"
              disabled={uploading}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) await onUploadFile(file);
              }}
            />
          </label>
          <button
            type="button"
            onClick={() => setPasteMode((v) => !v)}
            className="h-10 px-4 rounded-full border border-neutral-200 bg-neutral-50 text-sm font-semibold text-neutral-700 hover:border-neutral-900 transition-colors"
          >
            {pasteMode ? "Cancel paste" : "Paste text"}
          </button>
          {profile && (
            <button
              type="button"
              onClick={() => {
                syncForm();
                setEditing((v) => !v);
              }}
              className="h-10 px-4 rounded-full border border-neutral-200 bg-white text-sm font-semibold text-neutral-700 hover:border-neutral-900 inline-flex items-center gap-1.5"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>{editing ? "Close" : "Edit details"}</span>
            </button>
          )}
        </div>
      </div>

      {pasteMode && (
        <div className="mt-4 flex flex-col gap-3 p-4 rounded-2xl bg-neutral-50 border border-neutral-200">
          <textarea
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            rows={7}
            placeholder="Paste your full resume text here (experience, skills, projects, email, LinkedIn, etc.)..."
            className="w-full rounded-xl border border-neutral-200 bg-white p-3.5 text-sm outline-none focus:border-neutral-900"
          />
          <div className="flex justify-end">
            <button
              type="button"
              disabled={uploading || pasteText.trim().length < 40}
              onClick={async () => {
                await onPasteResume(pasteText);
                setPasteMode(false);
              }}
              className="h-10 px-5 rounded-xl bg-neutral-900 text-white text-sm font-semibold disabled:opacity-40"
            >
              {uploading ? "Parsing..." : "Save & Parse Resume"}
            </button>
          </div>
        </div>
      )}

      {profile && !editing && (
        <div className="mt-4 flex flex-col gap-3 pt-4 border-t border-dashed border-neutral-200">
          <div className="flex flex-wrap gap-3 text-xs sm:text-sm text-neutral-600">
            {profile.email && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-neutral-100 font-medium">
                <Mail className="w-3.5 h-3.5 text-neutral-500" />
                {profile.email}
              </span>
            )}
            {profile.phone && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-neutral-100 font-medium">
                <Phone className="w-3.5 h-3.5 text-neutral-500" />
                {profile.phone}
              </span>
            )}
            {profile.linkedinUrl && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-50 text-sky-800 font-medium">
                <Linkedin className="w-3.5 h-3.5" />
                LinkedIn linked
              </span>
            )}
            {profile.githubUrl && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-violet-50 text-violet-800 font-medium">
                <Globe className="w-3.5 h-3.5" />
                GitHub linked
              </span>
            )}
            {profile.yearsExperience !== null && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 font-semibold">
                <Sparkles className="w-3.5 h-3.5" />
                ~{profile.yearsExperience}+ yrs experience
              </span>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {profile.skills.slice(0, 18).map((skill) => (
              <span
                key={skill}
                className="px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200/70 text-xs font-semibold text-amber-900"
              >
                {skill}
              </span>
            ))}
            {profile.skills.length > 18 && (
              <span className="px-2.5 py-1 rounded-full bg-neutral-100 text-xs font-semibold text-neutral-500">
                +{profile.skills.length - 18} more
              </span>
            )}
          </div>
        </div>
      )}

      {profile && editing && (
        <form
          onSubmit={handleSaveEdit}
          className="mt-4 pt-4 border-t border-dashed border-neutral-200 grid grid-cols-1 sm:grid-cols-2 gap-3"
        >
          <input
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Full Name"
            className="h-10 px-3 rounded-xl border border-neutral-200 text-sm"
          />
          <input
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email (used when auto-filling ATS forms)"
            className="h-10 px-3 rounded-xl border border-neutral-200 text-sm"
          />
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Phone"
            className="h-10 px-3 rounded-xl border border-neutral-200 text-sm"
          />
          <input
            value={linkedinUrl}
            onChange={(e) => setLinkedinUrl(e.target.value)}
            placeholder="LinkedIn URL"
            className="h-10 px-3 rounded-xl border border-neutral-200 text-sm"
          />
          <input
            value={githubUrl}
            onChange={(e) => setGithubUrl(e.target.value)}
            placeholder="GitHub / Portfolio URL"
            className="h-10 px-3 rounded-xl border border-neutral-200 text-sm sm:col-span-2"
          />
          <input
            value={skillsText}
            onChange={(e) => setSkillsText(e.target.value)}
            placeholder="Skills (comma separated)"
            className="h-10 px-3 rounded-xl border border-neutral-200 text-sm sm:col-span-2"
          />
          <div className="sm:col-span-2 flex justify-end gap-2">
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 h-10 px-5 rounded-xl bg-neutral-900 text-white text-sm font-semibold"
            >
              <Check className="w-4 h-4" /> Save Profile
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
