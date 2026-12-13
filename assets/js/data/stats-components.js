/* ==========================================================================
   data/stats-components.js
   统计图表组件注册表。设置页和统计页都按这个顺序渲染。
   ========================================================================== */

(function (DayLog) {
  'use strict';

  DayLog.statsComponents = [
    {
      id: 'daily-progress',
      label: '每日进度',
      hint: '上线到下线的时间线，按状态着色，带下班倒计时',
      global: 'DayLogStatsDailyProgress',
      defaultW: 3,
      defaultH: 1
    },
    {
      id: 'task-volume',
      label: '任务量',
      hint: '近 7 / 30 天的每日任务数量，可切换历史日期',
      global: 'DayLogStatsTaskVolume',
      defaultW: 1,
      defaultH: 1
    },
    {
      id: 'task-duration',
      label: '标签用时占比',
      hint: '按标签统计任务用时，环形图 + 明细',
      global: 'DayLogStatsTaskDuration',
      defaultW: 2,
      defaultH: 1
    },
    {
      id: 'work-goal',
      label: '工时目标',
      hint: '本周 / 本月工时目标进度、剩余与预测',
      global: 'DayLogStatsWorkGoal',
      defaultW: 1,
      defaultH: 1
    },
    {
      id: 'work-heat',
      label: '工作热力',
      hint: '按月查看每天的工作时长、工作天数与连续天数',
      global: 'DayLogStatsWorkHeat',
      defaultW: 2,
      defaultH: 1
    },
    {
      id: 'task-bars',
      label: '任务用时',
      hint: '每条任务的用时与审核用时，支持类型/时间筛选和分页',
      global: 'DayLogStatsTaskBars',
      defaultW: 3,
      defaultH: 2
    }
  ];
})(window.DayLog = window.DayLog || {});
