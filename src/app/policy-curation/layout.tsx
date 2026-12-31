import { Metadata } from "next";
import { OG_IMAGE } from "@/lib/seo";
import { SITE_URL } from "@/lib/site";

export const metadata: Metadata = {
    title: {
        default: "政策キュレーション",
        template: "%s | こども（子供）NISA研究所",
    },
    description: "こどもNISAに関する最新の政策動向、税制改正情報、専門家の見解をキュレーション。2026年度税制改正大綱の解説など、信頼できる情報源からの情報をお届けします。",
    alternates: {
        canonical: "/policy-curation",
    },
    openGraph: {
        title: "政策キュレーション | こどもNISA研究所",
        description: "こどもNISAに関する最新の政策動向、税制改正情報をキュレーション。",
        url: `${SITE_URL}/policy-curation`,
        type: "website",
        images: [OG_IMAGE],
    },
};

export default function PolicyCurationLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return <>{children}</>;
}
