"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import {
  clearCloudWorkspace,
  hydrateCloudWorkspace,
} from "@/lib/demo-client-store";
import type { OrgWorkspaceData } from "@/lib/demo-seed";
import type { Department, UserRole } from "@/lib/types";
import {
  getEffectivePermissions,
  isFullAccessRole,
  normalizeRole,
  ROLE_META,
  type EffectivePermissions,
} from "@/lib/utils";

interface AuthUser {
  userId: string;
  email: string;
  fullName: string;
  role: UserRole;
  department?: Department;
  secondaryDepartments?: Department[];
  isDemo?: boolean;
}

interface RoleContextValue {
  user: AuthUser | null;
  role: UserRole;
  actualRole: UserRole;
  departments: Department[];
  previewRole: UserRole | null;
  setPreviewRole: (r: UserRole | null) => void;
  meta: EffectivePermissions;
  loading: boolean;
  refreshUser: () => Promise<void>;
}

const RoleContext = createContext<RoleContextValue | null>(null);

export function RoleProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [previewRole, setPreviewRoleState] = useState<UserRole | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (res.ok) {
        const json = (await res.json()) as { user: AuthUser | null };
        const normalized = json.user
          ? {
              ...json.user,
              role: normalizeRole(json.user.role),
              isDemo: json.user.isDemo !== false,
            }
          : null;

        if (normalized && !normalized.isDemo) {
          const stateRes = await fetch("/api/workspace/state", { cache: "no-store" });
          if (stateRes.ok) {
            const stateJson = (await stateRes.json()) as {
              mode?: "demo" | "cloud";
              orgs?: OrgWorkspaceData[];
            };
            if (stateJson.mode === "cloud" && Array.isArray(stateJson.orgs) && stateJson.orgs.length > 0) {
              hydrateCloudWorkspace(stateJson.orgs);
            }
          }
        } else {
          clearCloudWorkspace();
        }

        setUser(normalized);
        if (!normalized || !isFullAccessRole(normalized.role)) {
          setPreviewRoleState(null);
        }
      } else {
        clearCloudWorkspace();
        setUser(null);
        setPreviewRoleState(null);
      }
    } catch {
      clearCloudWorkspace();
      setUser(null);
      setPreviewRoleState(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void refreshUser();
    }, 0);
    return () => window.clearTimeout(id);
  }, [refreshUser]);

  useEffect(() => {
    if (pathname !== "/login" && user === null) {
      const id = window.setTimeout(() => {
        void refreshUser();
      }, 0);
      return () => window.clearTimeout(id);
    }
  }, [pathname, user, refreshUser]);

  const actualRole: UserRole = user?.role ?? "member";
  const setPreviewRole = useCallback(
    (r: UserRole | null) => {
      if (!isFullAccessRole(actualRole)) {
        setPreviewRoleState(null);
        return;
      }
      setPreviewRoleState(r);
    },
    [actualRole]
  );

  const role: UserRole =
    isFullAccessRole(actualRole) && previewRole ? previewRole : actualRole;

  const departments = useMemo<Department[]>(() => {
    const list: Department[] = [];
    if (user?.department) list.push(user.department);
    if (Array.isArray(user?.secondaryDepartments)) {
      for (const d of user.secondaryDepartments) {
        if (!list.includes(d)) list.push(d);
      }
    }
    return list;
  }, [user]);

  // When an Admin/Founder previews "Member" or "Ops", use pure role permissions
  // so they experience the exact baseline view for that role.
  const effectiveDepartments = useMemo<Department[]>(() => {
    if (previewRole && previewRole !== actualRole) return [];
    return departments;
  }, [previewRole, actualRole, departments]);

  const meta = useMemo(
    () => getEffectivePermissions(role, effectiveDepartments),
    [role, effectiveDepartments]
  );

  return (
    <RoleContext.Provider
      value={{
        user,
        role,
        actualRole,
        departments,
        previewRole,
        setPreviewRole,
        meta,
        loading,
        refreshUser,
      }}
    >
      {children}
    </RoleContext.Provider>
  );
}

export function useRole(): RoleContextValue {
  const ctx = useContext(RoleContext);
  if (!ctx) {
    return {
      user: null,
      role: "admin",
      actualRole: "admin",
      departments: [],
      previewRole: null,
      setPreviewRole: () => {},
      meta: ROLE_META.admin,
      loading: false,
      refreshUser: async () => {},
    };
  }
  return ctx;
}
