import React from "react";
import {
  NavigationContainer,
  NavigationContainerRef,
  DefaultTheme,
  Theme as NavigationTheme
} from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { useAuthStore } from "../state/authStore";
import { AuthStackParamList, AppStackParamList, AppTabParamList } from "./types";
import { Ionicons } from "@expo/vector-icons";
import AuthScreen from "../screens/AuthScreen";
import KernelStatusScreen from "../screens/KernelStatusScreen";
import BeadsTriageScreen from "../screens/BeadsTriageScreen";
import BeadDetailScreen from "../screens/BeadDetailScreen";
import CreateBeadScreen from "../screens/CreateBeadScreen";
import TodayScreen from "../screens/TodayScreen";
import NewRunScreen from "../screens/NewRunScreen";
import ActiveRunScreen from "../screens/ActiveRunScreen";
import ReflectionScreen from "../screens/ReflectionScreen";
import HistoryScreen from "../screens/HistoryScreen";
import SettingsScreen from "../screens/SettingsScreen";

const AuthStack = createNativeStackNavigator<AuthStackParamList>();
const AppStack = createNativeStackNavigator<AppStackParamList>();
const Tab = createBottomTabNavigator<AppTabParamList>();

const darkTheme: NavigationTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: "#0f1116",
    card: "#161922",
    border: "#1e2230",
    text: "#f4f6fb",
    primary: "#5de4c7",
    notification: "#5de4c7"
  }
};

function AppTabs() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarStyle: { backgroundColor: "#0f1116", borderTopColor: "#1e2230" },
        tabBarActiveTintColor: "#5de4c7",
        tabBarInactiveTintColor: "#8c95aa"
      }}
    >
      <Tab.Screen
        name="Kernel"
        component={KernelStatusScreen}
        options={{
          tabBarLabel: "Kernel",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="hardware-chip-outline" size={size} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="Beads"
        component={BeadsTriageScreen}
        options={{
          tabBarLabel: "Beads",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="git-branch-outline" size={size} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="Today"
        component={TodayScreen}
        options={{
          tabBarLabel: "Today",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="today-outline" size={size} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="History"
        component={HistoryScreen}
        options={{
          tabBarLabel: "History",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="time-outline" size={size} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="Settings"
        component={SettingsScreen}
        options={{
          tabBarLabel: "Settings",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="settings-outline" size={size} color={color} />
          ),
        }}
      />
    </Tab.Navigator>
  );
}

function AuthNavigator() {
  return (
    <AuthStack.Navigator>
      <AuthStack.Screen
        name="Auth"
        component={AuthScreen}
        options={{ headerShown: false }}
      />
    </AuthStack.Navigator>
  );
}

function AppNavigator() {
  return (
    <AppStack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: "#0f1116" },
        headerTintColor: "#f4f6fb",
        contentStyle: { backgroundColor: "#0f1116" }
      }}
    >
      <AppStack.Screen
        name="Tabs"
        component={AppTabs}
        options={{ headerShown: false }}
      />
      <AppStack.Screen
        name="NewRun"
        component={NewRunScreen}
        options={{ title: "Start a Run" }}
      />
      <AppStack.Screen
        name="ActiveRun"
        component={ActiveRunScreen}
        options={{ title: "Active Run" }}
      />
      <AppStack.Screen
        name="Reflection"
        component={ReflectionScreen}
        options={{ title: "Reflection" }}
      />
      <AppStack.Screen
        name="BeadDetail"
        component={BeadDetailScreen}
        options={{ title: "Bead" }}
      />
      <AppStack.Screen
        name="CreateBead"
        component={CreateBeadScreen}
        options={{ title: "New Bead", presentation: "modal" }}
      />
    </AppStack.Navigator>
  );
}

interface RootNavigatorProps {
  navigationRef?: React.RefObject<NavigationContainerRef<AppStackParamList>>;
}

export default function RootNavigator({ navigationRef }: RootNavigatorProps) {
  const token = useAuthStore((state) => state.token);

  return (
    <NavigationContainer theme={darkTheme} ref={navigationRef}>
      {token ? <AppNavigator /> : <AuthNavigator />}
    </NavigationContainer>
  );
}
