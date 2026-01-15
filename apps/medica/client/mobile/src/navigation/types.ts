import { NavigatorScreenParams } from "@react-navigation/native";
import { RunId } from "../lib/types";

export type AuthStackParamList = {
  Auth: undefined;
};

export type AppTabParamList = {
  Kernel: undefined;
  Beads: undefined;
  Today: undefined;
  History: undefined;
  Settings: undefined;
};

export type AppStackParamList = {
  Tabs: NavigatorScreenParams<AppTabParamList>;
  NewRun: undefined;
  ActiveRun: { runId?: RunId } | undefined;
  Reflection: { runId: RunId };
  BeadDetail: { beadId: string };
  CreateBead: undefined;
};
