import { useEffect } from "react";
import { AppHeader } from "./components/AppHeader";
import { ConfirmDialog } from "./components/ConfirmDialog";
import { ControlsBar } from "./components/ControlsBar";
import { KeysDrawer } from "./components/KeysDrawer";
import { KpiStrip } from "./components/KpiStrip";
import { LedgerPanel } from "./components/LedgerPanel";
import { RegistryPanel } from "./components/RegistryPanel";
import { Toast } from "./components/Toast";
import { WorkspacePanel } from "./components/WorkspacePanel";
import { useVectrix } from "./store/useVectrix";

export default function App() {
  const hydrate = useVectrix((state) => state.hydrate);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  return (
    <div className="console-grid min-h-screen bg-background">
      <a
        href="#workspace"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:border focus:border-accent/50 focus:bg-surface focus:px-3 focus:py-1.5 focus:text-[11px] focus:text-accent"
      >
        Skip to the run workspace
      </a>

      <AppHeader />

      <main className="mx-auto flex w-full max-w-[1680px] flex-col gap-3 px-3 py-3 sm:px-4">
        <KpiStrip />
        <ControlsBar />

        <div
          id="workspace"
          className="grid items-start gap-3 lg:grid-cols-[300px_minmax(0,1fr)] xl:grid-cols-[320px_minmax(0,1fr)_320px]"
        >
          <LedgerPanel className="order-2 lg:order-1 lg:sticky lg:top-3 lg:max-h-[calc(100vh_-_6rem)]" />

          <div className="order-1 min-h-0 lg:order-2">
            <WorkspacePanel />
          </div>

          <RegistryPanel className="order-3 lg:sticky lg:top-3 lg:max-h-[calc(100vh_-_6rem)]" />
        </div>
      </main>

      <KeysDrawer />
      <ConfirmDialog />
      <Toast />
    </div>
  );
}
