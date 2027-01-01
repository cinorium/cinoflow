/* Rows mirror the SQL schema. Kept loose on purpose: the database is the validator of record. */
export type Row = { [k: string]: any }; // eslint-disable-line @typescript-eslint/no-explicit-any

export const TABLES = {
  workspaces: ["id"],
  markets: ["id"],
  business_categories: ["id"],
  service_categories: ["id"],
  services: ["id"],
  businesses: ["id"],
  tags: ["id"],
  business_tags: ["business_id", "tag_id"],
  business_services: ["business_id", "service_id"],
  campaigns: ["id"],
  campaign_businesses: ["campaign_id", "business_id"],
  clients: ["id"],
  activities: ["id"],
  tasks: ["id"],
  client_records: ["id"],
  saved_views: ["id"],
  follow_ups: ["id"],
} as const;

export type Table = keyof typeof TABLES;

/** Tables with a `version` column, used to detect edit conflicts. */
export const VERSIONED: Table[] = ["businesses", "activities", "tasks"];
