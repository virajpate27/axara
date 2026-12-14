import { ReactNode, useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { sb } from '@/integrations/supabase/dev';
import { useSiteSettings } from '@/hooks/useSiteSettings';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';

// Settings only developers may read. Everything else is public site content.
// (Enforced by RLS in the database via site_settings.is_public - this list only decides what we write.)
export const PRIVATE_KEYS = new Set(['chatbot.extra_instructions', 'chatbot.model', 'email.enabled', 'email.from_address']);

export const errMsg = (e: unknown) => (e && typeof e === 'object' && 'message' in e ? String((e as any).message) : String(e));

/** Loads every setting (developers can read private ones too) and saves changes to the real table. */
export function useAllSettings() {
  const { refresh } = useSiteSettings();
  const [values, setValues] = useState<Record<string, any>>({});
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    const { data, error } = await sb.from('site_settings').select('key, value');
    if (error) toast.error(`Could not load settings: ${error.message}`);
    const map: Record<string, any> = {};
    (data ?? []).forEach((r: any) => { map[r.key] = r.value; });
    setValues(map);
    setLoading(false);
  }, []);
  useEffect(() => { reload(); }, [reload]);

  const save = useCallback(async (patch: Record<string, unknown>, successMsg = 'Settings saved') => {
    const rows = Object.entries(patch).map(([key, value]) => ({ key, value: value === undefined ? null : value, is_public: !PRIVATE_KEYS.has(key) }));
    const { error } = await sb.from('site_settings').upsert(rows, { onConflict: 'key' });
    if (error) { toast.error(`Save failed: ${error.message}`); return false; }
    toast.success(successMsg);
    await reload();
    await refresh();      // live website picks the change up immediately
    return true;
  }, [reload, refresh]);

  return { values, loading, reload, save };
}

export const Section = ({ title, description, children }: { title: string; description?: string; children: ReactNode }) => (
  <Card>
    <CardHeader>
      <CardTitle className="text-lg">{title}</CardTitle>
      {description && <CardDescription>{description}</CardDescription>}
    </CardHeader>
    <CardContent className="space-y-4">{children}</CardContent>
  </Card>
);

export const Confirm = ({
  open, onOpenChange, title, description, confirmLabel = 'Confirm', destructive = false, onConfirm,
}: {
  open: boolean; onOpenChange: (o: boolean) => void; title: string; description: ReactNode;
  confirmLabel?: string; destructive?: boolean; onConfirm: () => void | Promise<void>;
}) => (
  <AlertDialog open={open} onOpenChange={onOpenChange}>
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>{title}</AlertDialogTitle>
        <AlertDialogDescription asChild><div>{description}</div></AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>Cancel</AlertDialogCancel>
        <AlertDialogAction
          className={destructive ? 'bg-destructive text-destructive-foreground hover:bg-destructive/90' : undefined}
          onClick={() => onConfirm()}
        >{confirmLabel}</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
);

// ---- colour helpers: DB stores "H S% L%" (what the Tailwind theme uses), the picker needs hex ----
export const hslToHex = (hsl: string | null | undefined, fallback = '#1f2a5a') => {
  const m = hsl?.match(/^(\d{1,3}) (\d{1,3})% (\d{1,3})%$/);
  if (!m) return fallback;
  const h = +m[1], s = +m[2] / 100, l = +m[3] / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))));
  return '#' + [f(0), f(8), f(4)].map((x) => x.toString(16).padStart(2, '0')).join('');
};
export const hexToHsl = (hex: string) => {
  const r = parseInt(hex.slice(1, 3), 16) / 255, g = parseInt(hex.slice(3, 5), 16) / 255, b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  let h = 0, s = 0;
  if (d) {
    s = d / (1 - Math.abs(2 * l - 1));
    h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h = Math.round(h * 60); if (h < 0) h += 360;
  }
  return `${h} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`;
};

export const fmtBytes = (n: number) => {
  if (!n) return '0 B';
  const u = ['B', 'KB', 'MB', 'GB', 'TB']; const i = Math.min(Math.floor(Math.log(n) / Math.log(1024)), u.length - 1);
  return `${(n / 1024 ** i).toFixed(i ? 1 : 0)} ${u[i]}`;
};
