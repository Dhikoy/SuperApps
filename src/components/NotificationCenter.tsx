"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Modal } from "@/components/ui/Modal";
import { usePushNotification } from "@/components/usePushNotification";
import { InstallSteps, useInstallApp } from "@/components/useInstallApp";
import type { PendingNotifications } from "@/lib/pending-notifications";

type PendingItem = PendingNotifications["items"][number];

/** Jumlah di badge lonceng: tugas perangkat (install, notifikasi) + item menunggu persetujuan. */
export function notificationCount(opts: { needsInstall: boolean; needsPush: boolean; pending: number }) {
  return Number(opts.needsInstall) + Number(opts.needsPush) + Math.max(0, opts.pending);
}

function BellIcon({ active }: { active: boolean }) {
  return (
    <svg className={`w-5 h-5 ${active ? "text-[#503200]" : "text-slate-400"}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={active ? 2.25 : 1.75}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M15 17h5l-1.4-1.4A2 2 0 0118 14.2V11a6 6 0 00-4-5.66V5a2 2 0 10-4 0v.34A6 6 0 006 11v3.2a2 2 0 01-.6 1.4L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
    </svg>
  );
}

function Row({ title, desc, children }: { title: string; desc: string; children?: React.ReactNode }) {
  return (
    <li className="space-y-2 rounded-xl border border-slate-200 bg-white p-3.5">
      <div>
        <p className="text-sm font-semibold text-slate-900">{title}</p>
        <p className="text-xs text-slate-500">{desc}</p>
      </div>
      {children}
    </li>
  );
}

/** Tab "Notifikasi" di navbar bawah: semua yang perlu ditindaklanjuti di SuperApps. */
export function NotificationCenter() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<PendingItem[]>([]);
  const [showSteps, setShowSteps] = useState(false);
  const push = usePushNotification();
  const app = useInstallApp();

  useEffect(() => {
    let active = true;
    fetch("/api/notifications/pending", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: PendingNotifications | null) => active && setPending(data?.items ?? []))
      .catch(() => null);
    return () => {
      active = false;
    };
  }, [pathname]);

  const needsInstall = app.mode !== "hidden";
  const needsPush = push.state === "off" || push.state === "denied";
  const pendingTotal = pending.reduce((sum, item) => sum + item.count, 0);
  const count = notificationCount({ needsInstall, needsPush, pending: pendingTotal });

  async function handleInstall() {
    if (!(await app.install())) setShowSteps(true);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={count ? `Notifikasi, ${count} perlu tindakan` : "Notifikasi"}
        className="relative flex flex-1 flex-col items-center gap-0.5 rounded-[1.375rem] px-1 py-1.5 transition-transform active:scale-95"
      >
        <span className="relative p-1">
          <BellIcon active={open} />
          {count > 0 && (
            <span className="absolute -right-1 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[9px] font-bold leading-none text-white ring-2 ring-white">
              {count > 9 ? "9+" : count}
            </span>
          )}
        </span>
        <span className={`text-[10px] font-semibold ${open ? "text-[#503200]" : "text-slate-500"}`}>Notifikasi</span>
      </button>

      {open && (
        <Modal title="Notifikasi" subtitle={count ? `${count} perlu tindakan` : "Semua beres"} onClose={() => setOpen(false)}>
          {count === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">Tidak ada yang perlu ditindaklanjuti. 👍</p>
          ) : (
            <div className="space-y-4">
              {(needsInstall || needsPush) && (
                <section className="space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Perangkat ini</p>
                  <ul className="space-y-2">
                    {needsInstall && (
                      <Row
                        title="Install SuperApps"
                        desc={
                          app.mode === "ios"
                            ? "Wajib di iPhone agar pengingat clock in/out bisa masuk."
                            : "Buka dari ikon di layar utama, tanpa browser. Pengingat lebih andal."
                        }
                      >
                        {showSteps || app.mode !== "prompt" ? (
                          <div className="rounded-lg bg-[#fdf6e8] px-3 py-2 text-xs text-[#503200]">
                            <InstallSteps ios={app.mode === "ios"} />
                          </div>
                        ) : (
                          <button type="button" onClick={handleInstall} className="btn-primary w-full text-sm">
                            Install sekarang
                          </button>
                        )}
                      </Row>
                    )}
                    {needsPush && (
                      <Row title="Notifikasi clock in/out belum aktif" desc="Supaya diingatkan saat jam masuk & pulang, walau aplikasi ditutup.">
                        {push.state === "off" ? (
                          <button type="button" disabled={push.busy} onClick={push.enable} className="btn-primary w-full text-sm">
                            {push.busy ? "Memproses..." : "Aktifkan notifikasi"}
                          </button>
                        ) : (
                          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                            Diblokir di browser. Ketuk ikon gembok di samping alamat situs → Notifikasi → <b>Izinkan</b>,
                            lalu muat ulang.
                          </p>
                        )}
                      </Row>
                    )}
                  </ul>
                </section>
              )}

              {pending.length > 0 && (
                <section className="space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Menunggu persetujuan</p>
                  <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
                    {pending.map((item) => (
                      <li key={item.type}>
                        <Link
                          href={item.href}
                          onClick={() => setOpen(false)}
                          className="flex items-center justify-between gap-3 px-3.5 py-3 text-sm hover:bg-slate-50"
                        >
                          <span className="font-medium text-slate-800">{item.label}</span>
                          <span className="flex items-center gap-2 text-slate-400">
                            <span className="rounded-full bg-red-500 px-2 py-0.5 text-xs font-bold text-white">{item.count}</span>
                            →
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          )}
        </Modal>
      )}
    </>
  );
}
