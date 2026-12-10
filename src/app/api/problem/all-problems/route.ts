import { supabase } from "@/lib/supabaseClient";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const SUMMARY_COLUMNS = "id, title, slug, level, frontend_id, topics, created_by, created_at";

export async function GET(req: NextRequest) {
    try {
        const { searchParams } = new URL(req.url);
        const userId = searchParams.get("userId");

        // Fetch catalog problems and AI-generated problems in parallel with lightweight columns only
        const catalogQuery = supabase
            .from("problems")
            .select(SUMMARY_COLUMNS)
            .not("frontend_id", "is", null)
            .order("frontend_id", { ascending: true })
            .limit(1000);

        let genQuery = supabase
            .from("problems")
            .select(SUMMARY_COLUMNS)
            .is("frontend_id", null)
            .order("created_at", { ascending: false })
            .limit(200);

        if (userId) {
            genQuery = genQuery.eq("created_by", userId);
        }

        const [catalogRes, genRes] = await Promise.all([catalogQuery, genQuery]);

        if (catalogRes.error) throw catalogRes.error;

        const mapRow = (p: any, isGenerated: boolean) => ({
            ...p,
            _id: p.id,
            isGenerated,
            topics: Array.isArray(p.topics) ? p.topics.join(",") : p.topics || "",
        });

        const catalogProblems = (catalogRes.data || []).map((p) => mapRow(p, false));
        const generatedProblems = (genRes.data || []).map((p) => mapRow(p, true));

        return NextResponse.json(
            {
                success: true,
                message: "All problems fetched successfully",
                allProblems: catalogProblems,
                generatedProblems,
            },
            {
                status: 200,
                headers: {
                    "Cache-Control": userId
                        ? "private, max-age=10"
                        : "public, s-maxage=30, stale-while-revalidate=60",
                },
            }
        );
    } catch (error: any) {
        console.error("Error fetching all problems from Supabase:", error);
        return NextResponse.json(
            {
                success: false,
                message: error.message || "Something went wrong while fetching all problems",
            },
            { status: 500 }
        );
    }
}
