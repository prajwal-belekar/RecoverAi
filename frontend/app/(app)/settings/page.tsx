"use client";

import { FormEvent, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useToast } from "@/components/ui/Toast";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Skeleton } from "@/components/ui/Skeleton";

interface UserProfile {
  id: number;
  email: string;
  name: string;
  role: string;
  is_active: boolean;
  workspace_id: number | null;
}

export default function SettingsPage() {
  const { toast } = useToast();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [nameError, setNameError] = useState("");
  const [emailError, setEmailError] = useState("");
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [oldPasswordError, setOldPasswordError] = useState("");
  const [newPasswordError, setNewPasswordError] = useState("");
  const [confirmPasswordError, setConfirmPasswordError] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const p = await api.get<UserProfile>("/users/me");
        setProfile(p);
        setName(p.name);
        setEmail(p.email);
      } catch (e) {
        setLoadError(e instanceof Error ? e.message : "Failed to load profile");
      }
    })();
  }, []);

  async function handleProfileSubmit(e: FormEvent) {
    e.preventDefault();
    setNameError("");
    setEmailError("");
    if (!name.trim()) { setNameError("Name is required"); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setEmailError("Please enter a valid email address"); return; }
    setSavingProfile(true);
    try {
      const updated = await api.patch<UserProfile>("/users/me", { name: name.trim(), email: email.trim() });
      setProfile(updated);
      toast({ title: "Success", description: "Profile updated successfully", variant: "success" });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to update profile";
      setEmailError(msg);
      toast({ title: "Error", description: msg, variant: "danger" });
    } finally {
      setSavingProfile(false);
    }
  }

  async function handlePasswordSubmit(e: FormEvent) {
    e.preventDefault();
    setOldPasswordError("");
    setNewPasswordError("");
    setConfirmPasswordError("");
    let ok = true;
    if (!oldPassword) { setOldPasswordError("Current password is required"); ok = false; }
    if (newPassword.length < 8) { setNewPasswordError("New password must be at least 8 characters"); ok = false; }
    if (newPassword !== confirmPassword) { setConfirmPasswordError("Passwords do not match"); ok = false; }
    if (!ok) return;
    setSavingPassword(true);
    try {
      await api.patch("/users/me/password", { old_password: oldPassword, new_password: newPassword });
      toast({ title: "Success", description: "Password updated successfully", variant: "success" });
      setOldPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to update password";
      setOldPasswordError(msg);
      toast({ title: "Error", description: msg, variant: "danger" });
    } finally {
      setSavingPassword(false);
    }
  }

  if (loadError) {
    return <div className="rounded-lg bg-danger/10 border border-danger/30 p-4 text-danger" role="alert">{loadError}</div>;
  }
  if (!profile) {
    return (
      <div className="space-y-4 max-w-md">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-md">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Settings</h1>
        <p className="text-muted-foreground mt-1 text-sm">Role: {profile.role} · Workspace ID: {profile.workspace_id ?? "none"}</p>
      </div>

      <Card>
        <CardHeader><CardTitle>Profile</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={handleProfileSubmit} className="space-y-4" noValidate>
            <Input label="Name" type="text" value={name} onChange={(e) => setName(e.target.value)}
              error={nameError || undefined} disabled={savingProfile} required autoComplete="name" />
            <Input label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)}
              error={emailError || undefined} disabled={savingProfile} required autoComplete="email" />
            <Button type="submit" loading={savingProfile} className="w-full">Save profile</Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Change Password</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={handlePasswordSubmit} className="space-y-4" noValidate>
            <Input label="Current password" type="password" value={oldPassword} onChange={(e) => setOldPassword(e.target.value)}
              error={oldPasswordError || undefined} disabled={savingPassword} required autoComplete="current-password" showToggle />
            <Input label="New password" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)}
              error={newPasswordError || undefined} disabled={savingPassword} required autoComplete="new-password" showToggle
              helperText="At least 8 characters" />
            <Input label="Confirm new password" type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)}
              error={confirmPasswordError || undefined} disabled={savingPassword} required autoComplete="new-password" showToggle />
            <Button type="submit" loading={savingPassword} className="w-full">Update Password</Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
