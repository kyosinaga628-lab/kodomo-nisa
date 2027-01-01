import { Metadata } from "next";
import { OG_IMAGE } from "@/lib/seo";
import { SITE_URL } from "@/lib/site";

export const metadata: Metadata = {
    title: "こどもNISAとは",
    description: "2027年から始まるこどもNISA（未成年者特定累積投資勘定）の制度概要を詳しく解説。年間60万円・最大600万円の非課税投資、払出しルール、対象商品などをわかりやすく説明します。",
    alternates: {
        canonical: "/guide",
    },
    openGraph: {
        title: "こどもNISAとは | 制度の概要を詳しく解説",
        description: "2027年1月開始（確定）のこどもNISA制度を詳しく解説。年間60万円・最大600万円の非課税投資の仕組みを説明。",
        url: `${SITE_URL}/guide`,
        type: "article",
        images: [OG_IMAGE],
    },
};

export default function GuideLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return <>{children}</>;
}
