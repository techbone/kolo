"use client";

import dynamic from "next/dynamic";
import { Loading } from "./ui";

// Browser only: the example is dated from the moment you open it.
export const ExampleLoader = dynamic(() => import("./example"), { ssr: false, loading: () => <Loading label="Loading example" /> });
