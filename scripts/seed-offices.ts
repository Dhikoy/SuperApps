/**
 * Pastikan lokasi kantor bersama (geofence) ada di DB.
 * Semua karyawan boleh clock in di kantor aktif mana pun
 * (lihat resolveGeoOfficesForUser).
 *
 * Usage (VPS):
 *   cd /var/www/superappsBCI && npm run db:seed-offices
 */
import "dotenv/config";
import { prisma } from "../src/lib/prisma";

const SHARED_OFFICES = [
  {
    name: "Basecamp BCI Senopati",
    address: "Jl. Senopati No. 12, Jakarta Selatan",
    latitude: -6.2296,
    longitude: 106.8038,
    radiusMeters: 150,
  },
] as const;

async function main() {
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) {
    console.error("ERROR: DATABASE_URL tidak ada — cek file .env");
    process.exit(1);
  }
  console.log("Database:", dbUrl);

  for (const office of SHARED_OFFICES) {
    const existing = await prisma.officeLocation.findFirst({
      where: {
        OR: [
          { name: { contains: "Senopati" } },
          {
            AND: [
              { latitude: { gte: office.latitude - 0.0005, lte: office.latitude + 0.0005 } },
              { longitude: { gte: office.longitude - 0.0005, lte: office.longitude + 0.0005 } },
            ],
          },
        ],
      },
    });

    if (existing) {
      const updated = await prisma.officeLocation.update({
        where: { id: existing.id },
        data: {
          name: office.name,
          address: office.address,
          latitude: office.latitude,
          longitude: office.longitude,
          radiusMeters: office.radiusMeters,
          isActive: true,
        },
      });
      console.log(`UPDATED ${updated.name} (${updated.latitude}, ${updated.longitude}, r=${updated.radiusMeters}m)`);
      continue;
    }

    const created = await prisma.officeLocation.create({
      data: {
        name: office.name,
        address: office.address,
        latitude: office.latitude,
        longitude: office.longitude,
        radiusMeters: office.radiusMeters,
        isActive: true,
      },
    });
    console.log(`CREATED ${created.name} (${created.latitude}, ${created.longitude}, r=${created.radiusMeters}m)`);
  }

  const active = await prisma.officeLocation.findMany({
    where: { isActive: true },
    orderBy: { name: "asc" },
  });
  console.log(
    "Kantor aktif (semua karyawan boleh absen):",
    active.map((o) => `${o.name} @ ${o.latitude},${o.longitude}`).join(" | ")
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
