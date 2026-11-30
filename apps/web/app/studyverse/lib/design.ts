import { theme } from "antd";
import type { ThemeConfig } from "antd";

export type Appearance = "light" | "dark";
export const statusTagStyles = {
  warning: { root: { color: "var(--p2)" } },
  success: { root: { color: "var(--success)" } },
  error: { root: { color: "var(--danger)" } },
};

export function themeFor(mode: Appearance): ThemeConfig {
  const dark = mode === "dark";
  return {
    algorithm: dark ? theme.darkAlgorithm : theme.defaultAlgorithm,
    token: {
      colorPrimary: dark ? "#c6b3ff" : "#6543d6",
      colorLink: dark ? "#dacaff" : "#5231b5",
      colorBgLayout: dark ? "#171123" : "#f7f5fd",
      colorBgContainer: dark ? "#221a32" : "#ffffff",
      colorText: dark ? "#f6f1ff" : "#221735",
      colorTextSecondary: dark ? "#c4b8d6" : "#635873",
      colorTextPlaceholder: dark ? "#c4b8d6" : "#635873",
      colorTextDescription: dark ? "#c4b8d6" : "#635873",
      colorTextQuaternary: dark ? "#c4b8d6" : "#635873",
      colorSuccessText: dark ? "#a0e8ca" : "#17604c",
      colorErrorText: dark ? "#ffc2ce" : "#9d1734",
      colorWarningText: dark ? "#ffcca7" : "#89401a",
      colorError: dark ? "#ffa3b4" : "#a52438",
      controlHeight: 36,
      controlHeightSM: 30,
      borderRadius: 10,
      fontSize: 16,
      fontFamily: '"Be Vietnam Pro", system-ui, sans-serif',
      motion: false,
    },
    components: {
      Button: { colorPrimaryHover: dark ? "#dacaff" : "#5231b5",
        primaryColor: dark ? "#251842" : "#fff", defaultShadow: "none", primaryShadow: "none" },
      Card: { headerFontSize: 16, bodyPadding: 20 },
    },
  };
}
