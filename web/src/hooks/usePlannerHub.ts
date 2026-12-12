import { useEffect, useState } from "react";
import * as signalR from "@microsoft/signalr";
import { useQueryClient } from "@tanstack/react-query";
import { getApiBaseUrl, getStoredToken } from "@/lib/apiClient";

export type SyncConnectionState = "connected" | "reconnecting" | "offline";

export function usePlannerHub(enabled: boolean): SyncConnectionState {
  const queryClient = useQueryClient();
  const [state, setState] = useState<SyncConnectionState>("offline");

  useEffect(() => {
    if (!enabled) {
      setState("offline");
      return;
    }

    const connection = new signalR.HubConnectionBuilder()
      .withUrl(`${getApiBaseUrl()}/hubs/planner`, {
        accessTokenFactory: () => getStoredToken() ?? "",
      })
      .withAutomaticReconnect()
      .configureLogging(signalR.LogLevel.Warning)
      .build();

    connection.on("TasksChanged", () => {
      void queryClient.invalidateQueries({ queryKey: ["tasks"] });
      void queryClient.invalidateQueries({ queryKey: ["history"] });
    });

    connection.on("MembersChanged", () => {
      void queryClient.invalidateQueries({ queryKey: ["members"] });
      void queryClient.invalidateQueries({ queryKey: ["tasks"] });
      void queryClient.invalidateQueries({ queryKey: ["history"] });
    });

    connection.on("CategoriesChanged", () => {
      void queryClient.invalidateQueries({ queryKey: ["categories"] });
      void queryClient.invalidateQueries({ queryKey: ["tasks"] });
    });

    connection.on("SettingsChanged", () => {
      void queryClient.invalidateQueries({ queryKey: ["auth-status"] });
    });

    connection.on("ShoppingChanged", () => {
      void queryClient.invalidateQueries({ queryKey: ["shopping"] });
    });

    connection.on("NotesChanged", () => {
      void queryClient.invalidateQueries({ queryKey: ["notes"] });
    });

    connection.on("BillsChanged", () => {
      void queryClient.invalidateQueries({ queryKey: ["bills"] });
    });

    connection.on("MealsChanged", () => {
      void queryClient.invalidateQueries({ queryKey: ["meals"] });
    });

    connection.on("InventoryChanged", () => {
      void queryClient.invalidateQueries({ queryKey: ["inventory"] });
    });

    connection.onreconnecting(() => setState("reconnecting"));
    connection.onreconnected(() => {
      setState("connected");
      void queryClient.invalidateQueries();
    });
    connection.onclose(() => setState("offline"));

    let disposed = false;

    connection
      .start()
      .then(() => {
        if (!disposed) setState("connected");
      })
      .catch(() => {
        if (!disposed) setState("offline");
      });

    return () => {
      disposed = true;
      void connection.stop();
    };
  }, [enabled, queryClient]);

  return state;
}
