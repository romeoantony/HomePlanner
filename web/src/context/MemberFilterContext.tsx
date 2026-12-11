import React, { createContext, useContext, useEffect, useState } from "react";

const MEMBER_STORAGE_KEY = "homeplanner_active_member";

interface MemberFilterContextValue {
  activeMemberId: string | null;
  setActiveMemberId: (id: string | null) => void;
}

const MemberFilterContext = createContext<MemberFilterContextValue | undefined>(undefined);

export function MemberFilterProvider({ children }: { children: React.ReactNode }) {
  const [activeMemberId, setActiveMemberIdState] = useState<string | null>(() => {
    try {
      return localStorage.getItem(MEMBER_STORAGE_KEY);
    } catch {
      return null;
    }
  });

  useEffect(() => {
    try {
      if (activeMemberId) {
        localStorage.setItem(MEMBER_STORAGE_KEY, activeMemberId);
      } else {
        localStorage.removeItem(MEMBER_STORAGE_KEY);
      }
    } catch {
      // ignore storage access issues
    }
  }, [activeMemberId]);

  return (
    <MemberFilterContext.Provider
      value={{
        activeMemberId,
        setActiveMemberId: setActiveMemberIdState,
      }}
    >
      {children}
    </MemberFilterContext.Provider>
  );
}

export function useMemberFilter(): MemberFilterContextValue {
  const ctx = useContext(MemberFilterContext);
  if (!ctx) {
    throw new Error("useMemberFilter must be used inside MemberFilterProvider");
  }
  return ctx;
}
