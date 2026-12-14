/** Batas akurasi GPS presensi. Lokasi dari IP / Wi-Fi kasar (laptop) biasanya ratusan–ribuan meter. */
export const MAX_GPS_ACCURACY_M = 100;
/** Lokasi Telegram lebih tua dari ini dianggap basi. */
export const MAX_TELEGRAM_LOCATION_AGE_S = 120;

/** Pesan untuk kode GeolocationPositionError (1 ditolak, 2 tidak tersedia, 3 waktu habis). */
export function gpsErrorMessage(code: number) {
  if (code === 1) {
    return (
      "Akses lokasi ditolak untuk aplikasi ini. Buka ikon gembok / pengaturan situs di browser → Lokasi → Izinkan. " +
      "Di iPhone cek juga Pengaturan → Privasi & Keamanan → Layanan Lokasi → Safari / Chrome → Saat Digunakan, " +
      "lalu tekan Coba lagi."
    );
  }
  return (
    "Lokasi belum didapat. Pastikan Lokasi / GPS di HP menyala (mode akurasi tinggi), " +
    "tunggu sebentar di dekat jendela, lalu tekan Coba lagi."
  );
}

/** Periksa titik GPS dari HP. Mengembalikan pesan untuk karyawan, atau null bila lolos. */
export function checkGpsFix(fix: { latitude: unknown; longitude: unknown; accuracy: unknown }): string | null {
  const { latitude: lat, longitude: lng, accuracy } = fix;
  const validCoordinate =
    typeof lat === "number" &&
    typeof lng === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180 &&
    !(lat === 0 && lng === 0);
  if (!validCoordinate) return "Lokasi GPS tidak valid. Aktifkan GPS lalu coba lagi.";

  if (typeof accuracy !== "number" || !Number.isFinite(accuracy) || accuracy <= 0) {
    return "Akurasi GPS tidak terbaca. Muat ulang halaman, izinkan lokasi, lalu coba lagi.";
  }
  if (accuracy > MAX_GPS_ACCURACY_M) {
    return (
      `Sinyal GPS kurang akurat (±${Math.round(accuracy)} m, maksimal ${MAX_GPS_ACCURACY_M} m). ` +
      "Nyalakan GPS / mode akurasi tinggi di HP, tunggu sebentar di dekat jendela, lalu perbarui lokasi."
    );
  }
  return null;
}

type TelegramLocationMessage = {
  date: number;
  location: { latitude: number; longitude: number; horizontal_accuracy?: number };
  venue?: unknown;
  forward_origin?: unknown;
  forward_date?: number;
};

const USE_BUTTON = "Tekan tombol 📍 Kirim lokasi saya.";

/** Hanya terima lokasi SAAT INI yang dikirim lewat tombol, bukan diteruskan / dipilih di peta. */
export function checkTelegramLocation(msg: TelegramLocationMessage, nowMs = Date.now()): string | null {
  if (msg.forward_origin || msg.forward_date) return `Lokasi yang diteruskan (forward) tidak diterima. ${USE_BUTTON}`;
  if (msg.venue) return `Lokasi dari daftar tempat tidak diterima. ${USE_BUTTON}`;
  if (nowMs / 1000 - msg.date > MAX_TELEGRAM_LOCATION_AGE_S) {
    return `Lokasi sudah kedaluwarsa. ${USE_BUTTON}`;
  }
  // Telegram hanya menyertakan akurasi untuk lokasi dari GPS HP; titik yang dipilih manual di peta tidak punya
  if (msg.location.horizontal_accuracy == null) {
    return `Titik yang dipilih di peta tidak diterima, harus lokasi Anda saat ini. ${USE_BUTTON}`;
  }
  return checkGpsFix({
    latitude: msg.location.latitude,
    longitude: msg.location.longitude,
    accuracy: msg.location.horizontal_accuracy,
  });
}
