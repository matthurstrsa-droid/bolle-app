import { USE_MOCK } from "./config.js";

const impl = USE_MOCK
  ? (await import("./mock-datastore.js")).default
  : (await import("./firebase-datastore.js")).default;

export default impl;
