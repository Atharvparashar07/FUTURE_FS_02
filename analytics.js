/**
 * analytics.js
 * Core engine for Customer Retention & Churn Analytics
 */

const AnalyticsEngine = {
    dataset: [],
    stats: {
        totalCustomers: 0,
        activeCustomers: 0,
        churnedCustomers: 0,
        churnRate: 0,
        retentionRate: 0,
        arpu: 0,
        clv: 0,
        avgLifetime: 0,
        insights: [],
        recommendations: []
    },

    /**
     * Clean and validate the raw data from CSV
     */
    processData(rawData) {
        // Standardize keys (remove whitespace, lowercase)
        this.dataset = rawData.map(row => {
            const cleanRow = {};
            for (let key in row) {
                const cleanKey = key.trim().toLowerCase().replace(/ /g, '_');
                cleanRow[cleanKey] = row[key];
            }
            return cleanRow;
        });

        // 1. Convert Dates
        this.dataset.forEach(row => {
            row.join_date = new Date(row.join_date);
            row.last_active_date = new Date(row.last_active_date);

            // 2. Normalize Churn Status (Handle Yes/No, 1/0)
            const churn = String(row.churn_status).toLowerCase();
            row.is_churned = (churn === 'yes' || churn === '1' || churn === 'true');

            // 3. Numeric Fields
            row.monthly_fee = parseFloat(row.monthly_fee) || 0;
            row.usage_frequency = parseFloat(row.usage_frequency) || 0;

            // 4. Calculate Customer Lifetime in months
            const diffTime = Math.abs(row.last_active_date - row.join_date);
            row.lifetime_months = Math.max(1, Math.ceil(diffTime / (1000 * 60 * 60 * 24 * 30.44)));
        });

        this.calculateMetrics();
        return this.dataset;
    },

    calculateMetrics() {
        const total = this.dataset.length;
        if (total === 0) return;

        const churned = this.dataset.filter(r => r.is_churned).length;
        const active = total - churned;

        const totalRevenue = this.dataset.reduce((sum, r) => sum + r.monthly_fee, 0);
        const avgMonthlyFee = totalRevenue / total;

        const totalLifetime = this.dataset.reduce((sum, r) => sum + r.lifetime_months, 0);
        const avgLifetime = totalLifetime / total;

        this.stats = {
            totalCustomers: total,
            activeCustomers: active,
            churnedCustomers: churned,
            churnRate: ((churned / total) * 100).toFixed(1),
            retentionRate: ((active / total) * 100).toFixed(1),
            arpu: avgMonthlyFee.toFixed(2),
            avgLifetime: avgLifetime.toFixed(1),
            clv: (avgMonthlyFee * avgLifetime).toFixed(2)
        };

        this.generateAIInsights();
    },

    generateAIInsights() {
        const insights = [];
        const recs = [];

        // Pattern 1: High Churn in Basic Plan
        const basicData = this.aggregateBy('subscription_type').find(d => d.label.toLowerCase().includes('basic'));
        if (basicData && parseFloat(basicData.rate) > this.stats.churnRate * 1.5) {
            insights.push(`Basic subscription has ${basicData.rate}% churn, significantly higher than average.`);
            recs.push("Trial 'Pro' upgrades for Basic users to improve value perception.");
        }

        // Pattern 2: Usage Correlation
        const lowUsageChurn = this.dataset.filter(r => r.usage_frequency < 15 && r.is_churned).length;
        const totalLowUsage = this.dataset.filter(r => r.usage_frequency < 15).length;
        if (totalLowUsage > 0) {
            const lowUsageRate = (lowUsageChurn / totalLowUsage * 100).toFixed(1);
            if (lowUsageRate > this.stats.churnRate) {
                insights.push(`Low usage customers (<15 sessions) have a ${lowUsageRate}% churn risk.`);
                recs.push("Trigger automated re-engagement emails for users with <5 sessions in 14 days.");
            }
        }

        // Pattern 3: Tenure-based
        const earlyChurn = this.dataset.filter(r => r.lifetime_months <= 3 && r.is_churned).length;
        if (earlyChurn > this.stats.churnedCustomers * 0.4) {
            insights.push("Over 40% of churn occurs within the first 3 months (Onboarding Gap).");
            recs.push("Introduce a personalized onboarding concierge for new signups.");
        }

        this.stats.insights = insights;
        this.stats.recommendations = recs;
    },

    getCohortData() {
        // Group by Join Month
        const cohorts = {};
        this.dataset.forEach(row => {
            const month = `${row.join_date.getFullYear()}-${String(row.join_date.getMonth() + 1).padStart(2, '0')}`;
            if (!cohorts[month]) cohorts[month] = { total: 0, monthlyRetention: {} };
            cohorts[month].total++;
        });

        // Logic for monthly retention would go here
        return cohorts;
    },

    getChurnDrivers() {
        // Aggregations for charts
        const bySubscription = this.aggregateBy('subscription_type');
        const byRegion = this.aggregateBy('region');

        return { bySubscription, byRegion };
    },

    aggregateBy(field) {
        const aggr = {};
        this.dataset.forEach(row => {
            const val = row[field] || 'Unknown';
            if (!aggr[val]) aggr[val] = { total: 0, churned: 0 };
            aggr[val].total++;
            if (row.is_churned) aggr[val].churned++;
        });

        return Object.keys(aggr).map(key => ({
            label: key,
            count: aggr[key].total,
            churned: aggr[key].churned,
            rate: ((aggr[key].churned / aggr[key].total) * 100).toFixed(1)
        }));
    }
};

export default AnalyticsEngine;
