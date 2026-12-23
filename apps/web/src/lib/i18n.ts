export const PLAN_NAME_ZH: Record<string, string> = {
  monthly_pro: '月度 Pro 会员',
  quarterly_pro: '季度 Pro 会员',
  annual_pro: '年度 Pro 会员',
};

export const LOCKED_FEATURES_ZH: Record<string, string> = {
  'Week-by-week weight projection curve & milestones':
    '逐周体重变化预测曲线与关键里程碑节点',
  'Exact target goal date & daily calorie/macro breakdown':
    '精确目标达成日期与每日热量 / 三大营养素配比',
  'Personalized BMR/TDEE metabolic analysis':
    '个性化基础代谢（BMR）与每日总消耗（TDEE）分析',
  'Structured weekly Pilates & nutrition action plan':
    '专属每周普拉提训练节奏与饮食恢复行动计划',
};

export const ACTION_TEXT_ZH: Record<string, string> = {
  'Low-impact Pilates & Zone-2 metabolic conditioning':
    '低冲击普拉提塑形 + 二区有氧代谢燃脂训练',
  'High-protein satiety-focused meal timing':
    '高蛋白高饱腹感三餐节奏安排，减少夜间饥饿波动',
  'Daily NEAT step target (7,500–9,000 steps)':
    '每日非运动消耗步数目标（7,500–9,000 步）',
  'Progressive resistance training (45 min sessions)':
    '渐进式抗阻力量训练（每次 45 分钟，兼顾核心稳定）',
  'Post-workout protein & complex carb replenishment':
    '练后黄金窗口补充优质蛋白与慢碳，提升肌纤维修复',
  'Core stability & mobility priming':
    '核心稳定性与关节灵活度激活训练',
  'Cardiovascular endurance + functional Pilates flow':
    '心肺耐力提升 + 功能性普拉提流畅串联',
  'Balanced energy fueling around training windows':
    '围绕训练时段均衡分配碳水与蛋白，保持全天精力稳定',
  'Weekly stamina & flexibility progression':
    '每周循序提升体能耐力与柔韧度',
  'Consistent 30-min movement & posture routines':
    '每日 30 分钟规律运动与体态拉伸习惯',
  'Whole-food Mediterranean-style macro balance':
    '原型食物为主的地中海式均衡膳食结构',
  'Stress regulation & sleep hygiene tracking':
    '压力调节与规律作息睡眠节律追踪',
  'Anchor every meal with 25–35g lean protein to stabilize hunger.':
    '每顿正餐确保 25–35g 优质瘦蛋白，稳定血糖与饱腹感。',
  'Hydrate with 300ml water 15 minutes before main meals.':
    '正餐前 15 分钟饮用约 300ml 温水，温和提升代谢并避免过量进食。',
  'Add nutrient-dense calorie boosters like nuts, avocado, and olive oil.':
    '适量加入坚果、牛油果与初榨橄榄油等高营养密度食材，健康补充能量。',
  'Prioritize fiber-rich vegetables to keep energy steady in a deficit.':
    '优先摄入高纤维深色蔬菜，在热量缺口期维持肠道健康与稳定精力。',
  'Aim for 7.5–8 hours of consistent sleep to optimize cortisol and recovery.':
    '尽量保持每晚 7.5–8 小时规律睡眠，帮助调节皮质醇与加速体能恢复。',
  'Schedule 1–2 active recovery mobility sessions every week.':
    '每周安排 1–2 次主动恢复拉伸或低强度步行，降低疲劳与受伤风险。',
};

export function formatWeeksPreviewZh(raw: string): string {
  if (raw === '4–8 weeks') return '4–8 周';
  if (raw === '8–16 weeks') return '8–16 周';
  if (raw === '16+ weeks') return '16 周以上';
  return raw;
}

export function translateWarningZh(warning: string): string {
  if (warning.includes('1200 kcal')) {
    return '为保护基础代谢健康，系统已将每日建议热量安全保底在 1200 千卡以上。';
  }
  if (warning.includes('1500 kcal')) {
    return '为保护基础代谢健康，系统已将每日建议热量安全保底在 1500 千卡以上。';
  }
  if (warning.includes('1350 kcal')) {
    return '为保护基础代谢健康，系统已将每日建议热量安全保底在 1350 千卡以上。';
  }
  if (warning.includes('104 weeks')) {
    return '预计达成周期超过 104 周，系统已按最稳妥的 2 年规划窗口进行展示。';
  }
  if (warning.includes('18.5')) {
    return '您的目标体重对应的 BMI 略低于标准健康下限（18.5），建议结合专业营养师意见适度调整目标。';
  }
  if (warning.includes('BUILD_MUSCLE')) {
    return '您选择了增肌目标，但目标体重显著低于当前体重，系统已优先安排减脂重塑节奏。';
  }
  if (warning.includes('sustainable daily movement')) {
    return '您的基础消耗已接近安全热量底线，建议主要通过温和日常活动量提升来稳步推进目标。';
  }
  return warning;
}
