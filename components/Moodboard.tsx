import type { MoodboardData } from "@/lib/types";
import { Badge } from "@/components/Badge";
import { SparkIcon } from "@/components/icons";

export function Moodboard({ data }: { data: MoodboardData }) {
  return (
    <section className="moodboard dashboard-moodboard">
      <div className="mood-head"><div><span className="section-kicker">GENERATED MOODBOARD</span><h2>The direction at a glance</h2></div><span className="spark-box"><SparkIcon className="size-6" /></span></div>
      <div className="mood-grid">
        <div className="mood-block"><small>COLOR STORY</small><div className="color-row">{data.colors.map((color) => <span style={{ background: color }} key={color} />)}</div><p>A premium, flexible palette to keep the cart feeling cohesive.</p></div>
        <div className="mood-block"><small>THE VIBE</small><div className="tag-row">{data.vibeTags.map((tag) => <Badge key={tag}>✦ {tag}</Badge>)}</div></div>
        <div className="mood-block"><small>CATEGORIES</small><div className="tag-row">{data.categories.slice(0, 4).map((category) => <Badge key={category}>{category}</Badge>)}{data.categories.length > 4 && <Badge>+{data.categories.length - 4}</Badge>}</div></div>
        <div className="planner-note"><SparkIcon className="size-5" /><div><small>AI PLANNER NOTE</small><p>{data.plannerNote}</p></div></div>
      </div>
    </section>
  );
}
