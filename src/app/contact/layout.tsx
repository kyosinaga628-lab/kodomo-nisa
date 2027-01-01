import { Metadata } from "next";
import { OG_IMAGE } from "@/lib/seo";
import { SITE_URL } from "@/lib/site";

export const metadata: Metadata = {
    title: "お問い合わせ",
    description: "こどもNISA研究所へのお問い合わせフォーム。ご質問やご相談、サイトへのご意見などをお送りください。",
    alternates: {
        canonical: "/contact",
    },
    openGraph: {
        title: "お問い合わせ | こどもNISA研究所",
        description: "こどもNISA研究所へのお問い合わせ。ご質問やご相談をお送りください。",
        url: `${SITE_URL}/contact`,
        type: "website",
        images: [OG_IMAGE],
    },
    robots: {
        index: false,
        follow: true,
    },
};

export default function ContactLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return <>{children}</>;
}
