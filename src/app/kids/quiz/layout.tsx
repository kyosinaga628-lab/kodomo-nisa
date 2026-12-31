import { Metadata } from "next";
import { OG_IMAGE } from "@/lib/seo";
import { SITE_URL } from "@/lib/site";

export const metadata: Metadata = {
    title: "クイズにチャレンジ！",
    description: "お金や投資、NISAについて学んだことを、クイズでたしかめられるページです。",
    alternates: {
        canonical: "/kids/quiz",
    },
    openGraph: {
        title: "クイズにチャレンジ！ | こどもNISA研究所",
        description: "お金や投資、NISAについて学んだことを、クイズでたしかめられるページです。",
        url: `${SITE_URL}/kids/quiz`,
        type: "website",
        images: [OG_IMAGE],
    },
};

export default function KidsQuizLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return <>{children}</>;
}
