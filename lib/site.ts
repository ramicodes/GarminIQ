/** Name, tagline and web address of the app, as shown to people. */
export const APP_NAME = "Cadurel";
export const APP_TAGLINE = "Your training and recovery trends";
export const APP_HOST = "garminiq.vercel.app";
export const REPOSITORY_URL = "https://github.com/ramicodes/GarminIQ";

export interface PolicyFacts {
  /** Date of publication, written out, for example "5 January 2027". */
  effectiveDate: string | null;
  /** Legal name of the person or organization that runs the app. */
  operatorName: string | null;
  operatorAddress: string | null;
  contactEmail: string | null;
  /** How long database backups are kept, as shown by the database provider, for example "7 days". */
  backupRetention: string | null;
}

/** The privacy page stays unpublished until every value here is filled in. */
export const POLICY_FACTS: PolicyFacts = {
  effectiveDate: null,
  operatorName: null,
  operatorAddress: null,
  contactEmail: null,
  backupRetention: null,
};

export function isPolicyComplete(facts: PolicyFacts = POLICY_FACTS) {
  return Object.values(facts).every((value) => typeof value === "string" && value.trim() !== "");
}

/** An incomplete policy can be previewed in development but is never served in production. */
export function isPolicyVisible(facts: PolicyFacts = POLICY_FACTS, nodeEnvironment = process.env.NODE_ENV) {
  return isPolicyComplete(facts) || nodeEnvironment !== "production";
}
