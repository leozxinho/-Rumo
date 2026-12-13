import { ClientGate } from "@/components/app/client-gate";
import { Providers } from "@/components/app/providers";
import { AppShell } from "@/components/app/shell";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Providers>
      <ClientGate>
        <AppShell>{children}</AppShell>
      </ClientGate>
    </Providers>
  );
}
