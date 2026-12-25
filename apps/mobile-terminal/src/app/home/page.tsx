"use client";

import LandingPage from "@/components/LandingPage";

export default function HomePreviewPage() {
  return (
    <LandingPage
      onOpenLogin={() => {
        window.location.href = "/";
      }}
    />
  );
}
