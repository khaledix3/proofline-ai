import "@testing-library/jest-dom/vitest";
import { afterEach } from "vitest";
import { cleanup } from "@testing-library/react";
afterEach(cleanup);
import { beforeEach } from "vitest";
// The app uses hash routing; start every test on the default view.
beforeEach(() => {
  window.location.hash = "";
});
