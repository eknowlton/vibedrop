import type { UserRole } from "./types";

export interface PermissionActor {
  id: string;
  handle?: string | null;
  role?: UserRole | string | null;
}

export function getConfiguredAdminHandles(): Set<string> {
  const raw = process.env.ADMIN_HANDLES ?? "";
  return new Set(
    raw
      .split(",")
      .map((s) => s.trim().replace(/^@+/, "").toLowerCase())
      .filter(Boolean),
  );
}

export function isAdminHandle(handle?: string | null): boolean {
  if (!handle) return false;
  return getConfiguredAdminHandles().has(handle.toLowerCase());
}

export function resolveEffectiveRole(
  storedRole?: string | null,
  handle?: string | null,
): UserRole {
  if (storedRole === "admin" || isAdminHandle(handle)) {
    return "admin";
  }
  return "user";
}

export function isAdmin(actor?: PermissionActor | null): boolean {
  if (!actor) return false;
  return resolveEffectiveRole(actor.role, actor.handle) === "admin";
}

export function canEditApp(
  actor: PermissionActor | null | undefined,
  appAuthorId: string,
): boolean {
  if (!actor) return false;
  return actor.id === appAuthorId || isAdmin(actor);
}

export function canDeleteApp(
  actor: PermissionActor | null | undefined,
  appAuthorId: string,
): boolean {
  return canEditApp(actor, appAuthorId);
}

export function canDeletePoint(
  actor: PermissionActor | null | undefined,
  pointAuthorId: string,
  appAuthorId: string,
): boolean {
  if (!actor) return false;
  return (
    actor.id === pointAuthorId || actor.id === appAuthorId || isAdmin(actor)
  );
}
