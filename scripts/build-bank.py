# -*- coding: utf-8 -*-
"""从原单文件 HTML 抽取 900 题库与 190 官方模拟卷，应用 24 处勘误补丁并输出单一权威 JSON，
同时可同步刷新工作区知识库中的 Markdown 可检索汇编。
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
PROJECT_ROOT = HERE.parent
WORKSPACE_ROOT = PROJECT_ROOT.parents[1]

RAW_HTML = WORKSPACE_ROOT / "02-知识体系" / "题库-人工智能训练师三级" / "人工智能训练师三级刷题系统_v1.html"
ERRATA_JSON = PROJECT_ROOT / "src" / "data" / "errata.json"
OUT_JSON = PROJECT_ROOT / "src" / "data" / "questions.json"
OUT_MD = WORKSPACE_ROOT / "02-知识体系" / "题库-人工智能训练师三级" / "题库-按模块汇编.md"

UNITS = [
    (1, "单元01：职业道德与职业守则", "低（职业素养常识）"),
    (2, "单元02：计算机与办公软件基础", "低（Windows / 浏览器 / Office）"),
    (3, "单元03：法律法规与知识产权", "低（合规常识）"),
    (4, "单元04：数据采集、治理与常用工具", "中（数据工具链）"),
    (5, "单元05：数据采集策略、清洗、脱敏与质量合规", "高（数据预处理）"),
    (6, "单元06：AI 业务场景与功能模块", "高（任务建模认知）"),
    (7, "单元07：业务流程分析、优化与知识表示", "中（业务分析与知识图谱）"),
    (8, "单元08：机器学习与深度学习基础", "高（核心基础）"),
    (9, "单元09：模型训练、防过拟合与数据探索清洗", "高（核心基础）"),
    (10, "单元10：归一化、特征工程与数据标注规范", "高（核心基础）"),
    (11, "单元11：数据集划分、训练调优、监控与模型部署", "高（训练与部署全链路）"),
    (12, "单元12：云平台、容器化、HPC 与 AI 测试基础", "高（工程部署与测试）"),
    (13, "单元13：算法可解释性、交叉验证、测试分析与日志调试", "高（评估、测试与排错）"),
    (14, "单元14：数据拆解、特征选择与时序/文本/网络分析", "高（表格/时序/NLP 特征）"),
    (15, "单元15：推理性能优化、预处理细节与经典 ML/DL 算法", "高（算法原理与优化）"),
    (16, "单元16：强化学习、降维融合与智能解决方案规划", "中（方案与算法拓展）"),
    (17, "单元17：系统安全、云集成、可维护性与人机交互基础", "中（工程可靠性与系统设计）"),
    (18, "单元18：交互设计原则、多模态交互与用户研究", "低（偏 UI/UX 交互）"),
    (19, "单元19：用户反馈与原型设计工具", "低（XD / Axure / Figma / Sketch）"),
    (20, "单元20：培训讲义、教学方法与数据采集/标注指导", "中（后半段数据清洗与标注相关）"),
]


def norm(text: str) -> str:
    text = re.sub(r"[（(]\s*[)）]", "()", text)
    return re.sub(r"\s+", "", text)


def clean_stem(text: str) -> str:
    s = text.strip()
    s = re.sub(r"[（(]\s*[)）]", "（ ）", s)
    s = s.replace("的的总和", "的总和")
    return s


def fmt_bool(v: bool) -> str:
    return "正确" if v else "错误"


def build_dataset(raw_html: Path = RAW_HTML) -> dict:
    raw_text = raw_html.read_text(encoding="utf-8")
    match = re.search(r"const D=\((\{.*?\})\);", raw_text, re.S)
    if not match:
        raise RuntimeError(f"未能从 {RAW_HTML} 中解析出内置数据 const D")
    raw_data = json.loads(match.group(1))
    errata_doc = json.loads(ERRATA_JSON.read_text(encoding="utf-8"))
    patches: dict = errata_doc["patches"]

    # Map normalized stem -> exam reference id per type
    exam_refs: dict[str, dict[str, str]] = {"j": {}, "s": {}, "m": {}}
    official_exam_ids: list[str] = []

    # Build lookup from normalized stem -> unified id
    stem_to_id: dict[str, dict[str, str]] = {"j": {}, "s": {}, "m": {}}
    for qtype in ("j", "s", "m"):
        for idx, item in enumerate(raw_data["b" + qtype], 1):
            qid = f"{qtype}-{idx}"
            key = norm(item[0])
            if key in stem_to_id[qtype]:
                raise RuntimeError(f"题库存在重复题干：{qid} 与 {stem_to_id[qtype][key]}")
            stem_to_id[qtype][key] = qid

    for qtype in ("j", "s", "m"):
        for idx, item in enumerate(raw_data["e" + qtype], 1):
            key = norm(item[0])
            qid = stem_to_id[qtype].get(key)
            if not qid:
                raise RuntimeError(f"模拟卷 e{qtype}#{idx} 在主题库中找不到对应题干")
            ref = f"e{qtype}#{idx}"
            exam_refs[qtype][qid] = ref
            official_exam_ids.append(qid)

    questions: list[dict] = []
    used_patches: set[str] = set()

    for qtype in ("j", "s", "m"):
        for idx, item in enumerate(raw_data["b" + qtype], 1):
            qid = f"{qtype}-{idx}"
            unit_id = (idx - 1) // 15 + 1
            stem = clean_stem(item[0])
            exam_ref = exam_refs[qtype].get(qid)
            patch = patches.get(qid)

            if qtype == "j":
                answer = bool(patch["answer"]) if patch else bool(item[1])
                options = None
            elif qtype == "s":
                options = {k: str(v).strip() for k, v in sorted(item[1].items())}
                answer = str(patch["answer"]) if patch else str(item[2])
                if answer not in options or not options[answer]:
                    raise RuntimeError(f"单选题 {qid} 答案 {answer} 无效或选项为空")
            else:
                options = {k: str(v).strip() for k, v in sorted(item[1].items())}
                ans_raw = patch["answer"] if patch else item[2]
                answer = sorted(str(x) for x in ans_raw)
                if len(answer) < 2 or any(a not in options or not options[a] for a in answer):
                    raise RuntimeError(f"多选题 {qid} 答案 {answer} 无效或选项为空")

            if options is not None:
                for ok, ov in options.items():
                    if not ov:
                        raise RuntimeError(f"题目 {qid} 存在空选项 {ok}")

            record: dict = {
                "id": qid,
                "num": idx,
                "type": qtype,
                "unitId": unit_id,
                "stem": stem,
                "answer": answer,
            }
            if options is not None:
                record["options"] = options
            if exam_ref:
                record["examRef"] = exam_ref
            if patch:
                used_patches.add(qid)
                record["errata"] = {
                    "examRef": patch["examRef"],
                    "bankOriginal": patch["bankOriginal"],
                    "examOriginal": patch["examOriginal"],
                    "reason": patch["reason"],
                }
            questions.append(record)

    unused = sorted(set(patches.keys()) - used_patches)
    if unused:
        raise RuntimeError(f"存在未命中的勘误补丁：{unused}")

    if len(questions) != 900:
        raise RuntimeError(f"期望 900 题，实际 {len(questions)} 题")
    if len(official_exam_ids) != 190 or len(set(official_exam_ids)) != 190:
        raise RuntimeError(f"期望 190 道不重复官方模拟卷题，实际 {len(official_exam_ids)} 题")

    return {
        "schemaVersion": 2,
        "source": "https://github.com/xxiao1127 (人工智能训练师三级刷题系统_v1.html)",
        "errataVersion": errata_doc["version"],
        "counts": {"total": 900, "j": 300, "s": 300, "m": 300, "officialExam": 190, "errataFixed": len(used_patches)},
        "officialExamIds": official_exam_ids,
        "questions": questions,
    }


def render_markdown(dataset: dict) -> str:
    by_unit_type: dict[tuple[int, str], list[dict]] = {}
    for q in dataset["questions"]:
        by_unit_type.setdefault((q["unitId"], q["type"]), []).append(q)

    lines = [
        "---",
        "title: 人工智能训练师三级题库（按模块汇编）",
        "status: evergreen",
        "created: 2026-12-21",
        "updated: 2026-12-21",
        "tags: [人工智能训练师, 理论题库, 机器学习, 数据处理, 模型部署]",
        "related: [README.md, ../../01-赛事情报/02-技术要求与参考标准.md]",
        "---",
        "",
        "# 人工智能训练师三级题库（按模块汇编）",
        "",
        "> 由 `03-实操项目/人工智能训练师刷题系统/scripts/build-bank.py` 基于同目录 [人工智能训练师三级刷题系统_v1.html](人工智能训练师三级刷题系统_v1.html) 与勘误补丁统一生成（开源来源：`https://github.com/xxiao1127`，答案仅供参考，不代表世赛官方口径）。",
        "> 共收录 900 题（判断 300 + 单选 300 + 多选 300），按 20 个知识单元编排。官方模拟试卷的 190 题全部落在本题库内，已在对应题目旁标注 `模拟卷` 编号；原题库与模拟卷的 **24 处答案/选项冲突已全部统一勘误**（含 `es#128` 空选项补全与 `s-239` 实用性修正），勘误题以 `已勘误` 标注，详情见 [README.md](README.md)。",
        "",
    ]

    for unit_id, unit_title, rel_note in UNITS:
        start = (unit_id - 1) * 15 + 1
        end = unit_id * 15
        lines.append(f"## {unit_title}（第 {start}–{end} 题）")
        lines.append("")
        lines.append(f"世赛相关度：{rel_note}")
        lines.append("")

        lines.append("### 判断题")
        lines.append("")
        for q in by_unit_type[(unit_id, "j")]:
            tag = f" `模拟卷 {q['examRef']}`" if q.get("examRef") else ""
            err = f"（已勘误：{q['errata']['reason']}）" if q.get("errata") else ""
            lines.append(f"- **[判断 #{q['num']}]** {q['stem']}{tag} — **答案：{fmt_bool(q['answer'])}**{err}")
        lines.append("")

        lines.append("### 单选题")
        lines.append("")
        for q in by_unit_type[(unit_id, "s")]:
            tag = f" `模拟卷 {q['examRef']}`" if q.get("examRef") else ""
            opt_str = " ｜ ".join(f"{k}. {v}" for k, v in q["options"].items())
            err = f" ｜ 已勘误：{q['errata']['reason']}" if q.get("errata") else ""
            lines.append(f"- **[单选 #{q['num']}]** {q['stem']}{tag}")
            lines.append(f"  - 选项：{opt_str}")
            lines.append(f"  - **答案：{q['answer']}**{err}")
            lines.append("")

        lines.append("### 多选题")
        lines.append("")
        for q in by_unit_type[(unit_id, "m")]:
            tag = f" `模拟卷 {q['examRef']}`" if q.get("examRef") else ""
            opt_str = " ｜ ".join(f"{k}. {v}" for k, v in q["options"].items())
            ans_str = "、".join(q["answer"])
            err = f" ｜ 已勘误：{q['errata']['reason']}" if q.get("errata") else ""
            lines.append(f"- **[多选 #{q['num']}]** {q['stem']}{tag}")
            lines.append(f"  - 选项：{opt_str}")
            lines.append(f"  - **答案：{ans_str}**{err}")
            lines.append("")

    return "\n".join(lines).rstrip() + "\n"


def main() -> int:
    parser = argparse.ArgumentParser(description="构建统一权威题库 JSON 并同步知识库 Markdown 汇编")
    parser.add_argument("--raw-html", type=Path, default=RAW_HTML, help="原始单文件 HTML 刷题系统路径")
    parser.add_argument("--check", action="store_true", help="仅校验数据与现存产物一致，不写盘")
    parser.add_argument("--no-md", action="store_true", help="不更新知识库 Markdown 汇编")
    args = parser.parse_args()

    dataset = build_dataset(args.raw_html)
    json_text = json.dumps(dataset, ensure_ascii=False, indent=2) + "\n"
    md_text = render_markdown(dataset)

    if args.check:
        if not OUT_JSON.is_file() or OUT_JSON.read_text(encoding="utf-8") != json_text:
            print(f"[FAIL] {OUT_JSON} 缺失或与当前源/补丁不一致，请重新运行 build-bank.py", file=sys.stderr)
            return 1
        if not args.no_md:
            if not OUT_MD.is_file() or OUT_MD.read_text(encoding="utf-8") != md_text:
                print(f"[FAIL] {OUT_MD} 与当前源/补丁不一致，请重新运行 build-bank.py", file=sys.stderr)
                return 1
        print(f"[OK] 校验通过：{dataset['counts']}")
        return 0

    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    OUT_JSON.write_text(json_text, encoding="utf-8", newline="\n")
    print(f"[OK] 已生成 {OUT_JSON} ({len(json_text.encode('utf-8'))} bytes)")

    if not args.no_md:
        OUT_MD.write_text(md_text, encoding="utf-8", newline="\n")
        print(f"[OK] 已同步 {OUT_MD} ({len(md_text.encode('utf-8'))} bytes)")

    print(f"[SUMMARY] {dataset['counts']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
