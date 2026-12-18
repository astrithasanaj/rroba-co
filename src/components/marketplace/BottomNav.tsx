import { Link, useRouterState } from "@tanstack/react-router";
import { MessageSquare, Search, SquarePlus, User } from "lucide-react";
import { useTranslation } from "@/i18n";

type NavRoute = "/" | "/search" | "/sell" | "/messages" | "/profile";

export const BottomNav = () => {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const { t } = useTranslation();

  const items: { icon: string; route: NavRoute; label: string }[] = [
    { icon: "ti-home", route: "/", label: t("home.nav_home") },
    { icon: "ti-search", route: "/search", label: t("home.nav_search") },
    { icon: "plus", route: "/sell", label: t("home.nav_sell") },
    { icon: "ti-message", route: "/messages", label: t("home.nav_messages") },
    { icon: "ti-user", route: "/profile", label: t("home.nav_profile") },
  ];

  // Home only: a floating frosted bar with icons alone. Every other page keeps
  // the bar below unchanged.
  if (path === "/") {
    return (
      <div
        className="nav-bar bottom-nav bottom-nav--glass backdrop-blur-[22px] backdrop-saturate-150"
        style={{
          position: "fixed",
          bottom: "calc(12px + env(safe-area-inset-bottom, 0px) * 0.5)",
          left: "50%",
          transform: "translateX(-50%)",
          width: "calc(100% - 24px)",
          maxWidth: "456px",
          height: "54px",
          borderRadius: "27px",
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-around",
          zIndex: 99999,
          padding: "0 6px",
          margin: "0",
          boxSizing: "border-box",
        }}
      >
        {items.map((item) => {
          const isActive = path === item.route;
          const iconProps = { "aria-hidden": true, width: 25, height: 25, strokeWidth: 1.8 } as const;
          return (
            <Link
              key={item.route}
              to={item.route}
              preload="intent"
              aria-label={item.label}
              aria-current={isActive ? "page" : undefined}
              style={{
                display: "grid",
                placeItems: "center",
                width: 62,
                height: 44,
                flexShrink: 0,
                borderRadius: 22,
                textDecoration: "none",
                WebkitTapHighlightColor: "transparent",
                backgroundColor: isActive
                  ? "color-mix(in srgb, var(--home-wine) 16%, transparent)"
                  : "transparent",
                color: isActive ? "var(--home-wine)" : "var(--home-ink)",
              }}
            >
              {item.route === "/" ? (
                <svg aria-hidden="true" width={25} height={25} viewBox="0 0 24 24">
                  <path
                    d="M4 10.4 12 4l8 6.4V19a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19z"
                    fill="currentColor"
                    stroke="currentColor"
                    strokeWidth={1.8}
                    strokeLinejoin="round"
                  />
                  <rect x="10.2" y="14.2" width="3.6" height="4.3" rx="0.9" fill="var(--background)" opacity="0.85" />
                </svg>
              ) : item.route === "/search" ? (
                <Search {...iconProps} />
              ) : item.route === "/sell" ? (
                <SquarePlus {...iconProps} />
              ) : item.route === "/messages" ? (
                <MessageSquare {...iconProps} />
              ) : (
                <User {...iconProps} />
              )}
            </Link>
          );
        })}
      </div>
    );
  }

  return (
    <div
      className="nav-bar bottom-nav"
      style={{
        position: "fixed",
        bottom: "calc(12px + env(safe-area-inset-bottom, 0px) * 0.5)",
        left: "50%",
        transform: "translateX(-50%)",
        width: "calc(100% - 24px)",
        maxWidth: "456px",
        height: "76px",
        background: "var(--brand-surface)",
        border: "1px solid var(--brand-border)",
        borderRadius: "38px",
        display: "flex",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-around",
        zIndex: 99999,
        padding: "0 8px",
        margin: "0",
        boxSizing: "border-box",
        boxShadow: "0 12px 32px -16px rgba(29,27,24,0.25)",
      }}
    >
      {items.map((item) => {
        const isActive = path === item.route;
        const isSell = item.icon === "plus";

        return (
          <Link
            key={item.route}
            to={item.route}
            preload="intent"
            aria-label={item.label}
            className={`tap-icon ${isSell ? "nav-sell-btn" : "nav-item"}`}
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 2,
              width: 60,
              height: 60,
              flexShrink: 0,
              borderRadius: "50%",
              textDecoration: "none",
              backgroundColor: isSell
                ? "var(--home-wine)"
                : isActive
                  ? "var(--brand-rose-soft)"
                  : "transparent",
              color: isSell ? "#ffffff" : isActive ? "var(--home-wine)" : "var(--home-ink)",
            }}
          >
            <i
              className={`ti ${isSell ? "ti-plus" : item.icon}`}
              style={{ fontSize: isSell ? 24 : 22, lineHeight: 1 }}
            />
            <span className="type-nav-label" style={{ fontSize: "var(--type-nav-size)", lineHeight: 1.35, fontWeight: 500 }}>{item.label}</span>
          </Link>
        );
      })}
    </div>
  );
};
