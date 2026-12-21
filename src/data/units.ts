export type RelevanceLevel = 'high' | 'medium' | 'low';

export interface UnitMeta {
  id: number;
  code: string;
  title: string;
  shortTitle: string;
  range: [number, number];
  relevance: RelevanceLevel;
  relevanceNote: string;
}

export const UNITS: UnitMeta[] = [
  { id: 1, code: 'U01', title: '职业道德与职业守则', shortTitle: '职业道德', range: [1, 15], relevance: 'low', relevanceNote: '职业素养常识' },
  { id: 2, code: 'U02', title: '计算机与办公软件基础', shortTitle: '办公基础', range: [16, 30], relevance: 'low', relevanceNote: 'Windows / 浏览器 / Office' },
  { id: 3, code: 'U03', title: '法律法规与知识产权', shortTitle: '法律法规', range: [31, 45], relevance: 'low', relevanceNote: '合规常识' },
  { id: 4, code: 'U04', title: '数据采集、治理与常用工具', shortTitle: '数据工具', range: [46, 60], relevance: 'medium', relevanceNote: '数据工具链' },
  { id: 5, code: 'U05', title: '数据采集策略、清洗、脱敏与质量合规', shortTitle: '清洗脱敏', range: [61, 75], relevance: 'high', relevanceNote: '数据预处理核心' },
  { id: 6, code: 'U06', title: 'AI 业务场景与功能模块', shortTitle: 'AI 场景', range: [76, 90], relevance: 'high', relevanceNote: '任务建模认知' },
  { id: 7, code: 'U07', title: '业务流程分析、优化与知识表示', shortTitle: '流程与图谱', range: [91, 105], relevance: 'medium', relevanceNote: '业务分析与知识图谱' },
  { id: 8, code: 'U08', title: '机器学习与深度学习基础', shortTitle: 'ML / DL 基础', range: [106, 120], relevance: 'high', relevanceNote: '核心基础' },
  { id: 9, code: 'U09', title: '模型训练、防过拟合与数据探索清洗', shortTitle: '训练与探索', range: [121, 135], relevance: 'high', relevanceNote: '核心基础' },
  { id: 10, code: 'U10', title: '归一化、特征工程与数据标注规范', shortTitle: '特征与标注', range: [136, 150], relevance: 'high', relevanceNote: '核心基础' },
  { id: 11, code: 'U11', title: '数据集划分、训练调优、监控与模型部署', shortTitle: '调优与部署', range: [151, 165], relevance: 'high', relevanceNote: '训练与部署全链路' },
  { id: 12, code: 'U12', title: '云平台、容器化、HPC 与 AI 测试基础', shortTitle: '云与测试', range: [166, 180], relevance: 'high', relevanceNote: '工程部署与测试' },
  { id: 13, code: 'U13', title: '算法可解释性、交叉验证、测试分析与日志调试', shortTitle: '评估与调试', range: [181, 195], relevance: 'high', relevanceNote: '评估、测试与排错' },
  { id: 14, code: 'U14', title: '数据拆解、特征选择与时序/文本/网络分析', shortTitle: '数据拆解', range: [196, 210], relevance: 'high', relevanceNote: '表格/时序/NLP 特征' },
  { id: 15, code: 'U15', title: '推理性能优化、预处理细节与经典 ML/DL 算法', shortTitle: '算法与性能', range: [211, 225], relevance: 'high', relevanceNote: '算法原理与优化' },
  { id: 16, code: 'U16', title: '强化学习、降维融合与智能解决方案规划', shortTitle: '方案规划', range: [226, 240], relevance: 'medium', relevanceNote: '方案与算法拓展' },
  { id: 17, code: 'U17', title: '系统安全、云集成、可维护性与人机交互基础', shortTitle: '安全与交互', range: [241, 255], relevance: 'medium', relevanceNote: '工程可靠性与系统设计' },
  { id: 18, code: 'U18', title: '交互设计原则、多模态交互与用户研究', shortTitle: '交互设计', range: [256, 270], relevance: 'low', relevanceNote: '偏 UI/UX 交互' },
  { id: 19, code: 'U19', title: '用户反馈与原型设计工具', shortTitle: '原型工具', range: [271, 285], relevance: 'low', relevanceNote: 'XD / Axure / Figma / Sketch' },
  { id: 20, code: 'U20', title: '培训讲义、教学方法与数据采集/标注指导', shortTitle: '培训与标注', range: [286, 300], relevance: 'medium', relevanceNote: '后半段数据清洗与标注相关' },
];

export const UNIT_BY_ID: Record<number, UnitMeta> = Object.fromEntries(
  UNITS.map((u) => [u.id, u]),
);
