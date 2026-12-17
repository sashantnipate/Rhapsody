/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as http from "../http.js";
import type * as migrations from "../migrations.js";
import type * as modelShares from "../modelShares.js";
import type * as models from "../models.js";
import type * as trellis from "../trellis.js";
import type * as trellisHelpers from "../trellisHelpers.js";
import type * as users from "../users.js";
import type * as verifyAuth from "../verifyAuth.js";
import type * as workspace from "../workspace.js";
import type * as workspaceAssets from "../workspaceAssets.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  http: typeof http;
  migrations: typeof migrations;
  modelShares: typeof modelShares;
  models: typeof models;
  trellis: typeof trellis;
  trellisHelpers: typeof trellisHelpers;
  users: typeof users;
  verifyAuth: typeof verifyAuth;
  workspace: typeof workspace;
  workspaceAssets: typeof workspaceAssets;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  migrations: import("@convex-dev/migrations/_generated/component.js").ComponentApi<"migrations">;
};
