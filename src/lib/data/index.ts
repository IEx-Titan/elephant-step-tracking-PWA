// Where the screens' data comes from: the database when one is connected,
// otherwise sample data. The only module that knows there are two sources.

import type { CampData } from "@/lib/api/builders";
import { getDb } from "@/lib/db";
import type { Camp, Elephant } from "@/lib/domain/types";
import { dbCampData, dbCamps, dbElephantData } from "./database";
import { sampleCampData, sampleCamps, sampleElephantData } from "./sample";

export async function getCamps(): Promise<Camp[]> {
  const db = await getDb();
  return db ? dbCamps(db) : sampleCamps();
}

/** `null` for an unknown camp. */
export async function getCampData(campId: string, now: Date): Promise<CampData | null> {
  const db = await getDb();
  return db ? dbCampData(db, campId, now) : sampleCampData(campId, now);
}

/** The elephant and its camp, or null for an unknown id. */
export async function getElephantData(
  id: string,
  now: Date,
): Promise<{ elephant: Elephant; data: CampData } | null> {
  const db = await getDb();
  return db ? dbElephantData(db, id, now) : sampleElephantData(id, now);
}
