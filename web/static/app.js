// Client-side controller for KYC & Transaction Monitoring Dashboard

let currentTierFilter = "ALL";
let searchQuery = "";
let portfolioData = null;

document.addEventListener("DOMContentLoaded", () => {
    initTabs();
    initControls();
    loadPortfolio();
    loadCustomers();
    initSimulator();
});

function initTabs() {
    const tabs = document.querySelectorAll(".nav-tab");
    tabs.forEach(tab => {
        tab.addEventListener("click", () => {
            tabs.forEach(t => t.classList.remove("active"));
            tab.classList.add("active");
            
            const target = tab.dataset.target;
            document.querySelectorAll(".tab-content").forEach(el => el.style.display = "none");
            document.getElementById(target).style.display = "block";
        });
    });
}

function initControls() {
    // Search
    const searchInput = document.getElementById("search-input");
    let debounceTimer;
    searchInput.addEventListener("input", (e) => {
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
            searchQuery = e.target.value.trim();
            loadCustomers();
        }, 250);
    });

    // Tier filters
    const filterButtons = document.querySelectorAll(".filter-btn");
    filterButtons.forEach(btn => {
        btn.addEventListener("click", () => {
            filterButtons.forEach(b => b.classList.remove("active"));
            btn.classList.add("active");
            currentTierFilter = btn.dataset.tier;
            loadCustomers();
        });
    });

    // Modal close
    document.getElementById("close-dossier").addEventListener("click", closeDossier);
    document.getElementById("modal-overlay").addEventListener("click", (e) => {
        if (e.target.id === "modal-overlay") closeDossier();
    });
}

async function loadPortfolio() {
    try {
        const res = await fetch("/api/portfolio");
        const data = await res.json();
        portfolioData = data;

        document.getElementById("kpi-total-cust").textContent = data.total_customers.toLocaleString();
        document.getElementById("kpi-total-tx").textContent = data.total_transactions.toLocaleString();
        document.getElementById("kpi-total-alerts").textContent = data.total_alerts.toLocaleString();
        
        const tiers = data.tier_distribution || {};
        const highCrit = (tiers.HIGH?.count || 0) + (tiers.CRITICAL?.count || 0);
        document.getElementById("kpi-high-crit").textContent = highCrit.toLocaleString();
    } catch (err) {
        console.error("Failed to load portfolio KPIs:", err);
    }
}

async function loadCustomers() {
    const tbody = document.getElementById("customer-table-body");
    tbody.innerHTML = `<tr><td colspan="7" style="text-align: center; color: var(--text-muted); padding: 30px;">Loading customer cohort...</td></tr>`;

    try {
        let url = `/api/customers?tier=${currentTierFilter}`;
        if (searchQuery) url += `&q=${encodeURIComponent(searchQuery)}`;

        const res = await fetch(url);
        const data = await res.json();

        if (data.customers.length === 0) {
            tbody.innerHTML = `<tr><td colspan="7" style="text-align: center; color: var(--text-muted); padding: 30px;">No matching customers found.</td></tr>`;
            return;
        }

        tbody.innerHTML = "";
        data.customers.forEach(c => {
            const tr = document.createElement("tr");
            tr.onclick = () => openDossier(c.customer_id);

            const score = c.composite_score ? c.composite_score.toFixed(1) : "N/A";
            const alerts = c.alert_count || 0;
            const alertBadge = alerts > 0 
                ? `<span class="badge badge-${c.highest_alert_severity || 'HIGH'}">${alerts} Alert(s)</span>`
                : `<span style="color: var(--text-muted);">Clean</span>`;

            tr.innerHTML = `
                <td style="font-weight: 600; color: var(--accent-blue);">${c.customer_id}</td>
                <td><strong>${c.first_name} ${c.last_name}</strong></td>
                <td>${c.citizenship} <span style="color: var(--text-muted); font-size: 11px;">(${c.residence_country})</span></td>
                <td>${c.occupation}</td>
                <td><span class="badge badge-${c.risk_tier}">${c.risk_tier}</span></td>
                <td style="font-weight: 700;">${score}</td>
                <td>${alertBadge}</td>
            `;
            tbody.appendChild(tr);
        });
    } catch (err) {
        console.error("Failed to load customer list:", err);
        tbody.innerHTML = `<tr><td colspan="7" style="text-align: center; color: #ef4444;">Error loading customer data.</td></tr>`;
    }
}

async function openDossier(customerId) {
    const modal = document.getElementById("modal-overlay");
    modal.classList.add("open");

    const content = document.getElementById("dossier-content");
    content.innerHTML = `<div style="text-align: center; padding: 50px; color: var(--text-muted);">Fetching Customer 360 Dossier...</div>`;

    try {
        const res = await fetch(`/api/customer?id=${encodeURIComponent(customerId)}`);
        const data = await res.json();
        renderDossier(data);
    } catch (err) {
        content.innerHTML = `<div style="color: #ef4444; padding: 30px;">Failed to load dossier for ${customerId}.</div>`;
    }
}

function closeDossier() {
    document.getElementById("modal-overlay").classList.remove("open");
}

function renderDossier(data) {
    const { customer, assessment, alerts, transactions } = data;
    const content = document.getElementById("dossier-content");

    const p = assessment.parsed || {};
    const checklist = assessment.action_checklist ? JSON.parse(assessment.action_checklist) : [];

    content.innerHTML = `
        <!-- Header Profile -->
        <div style="background: var(--bg-card); border: 1px solid var(--border-color); padding: 18px 20px; border-radius: 8px;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
                <div>
                    <h2 style="font-size: 20px;">${customer.first_name} ${customer.last_name}</h2>
                    <p style="color: var(--text-secondary); font-size: 13px;">ID: ${customer.customer_id} | ${customer.occupation} | Age: ${customer.age}</p>
                </div>
                <div style="text-align: right;">
                    <span class="badge badge-${assessment.risk_tier}" style="font-size: 13px; padding: 4px 10px;">${assessment.risk_tier} RISK</span>
                    <div style="font-size: 22px; font-weight: 800; margin-top: 4px;">${assessment.composite_score.toFixed(1)} <span style="font-size: 12px; color: var(--text-muted);">/ 100</span></div>
                </div>
            </div>
            <div style="font-size: 12px; padding: 10px 14px; background: rgba(59, 130, 246, 0.1); border-left: 3px solid var(--accent-blue); border-radius: 4px;">
                <strong>Governance Directive:</strong> ${assessment.recommended_action}
            </div>
        </div>

        <!-- 4 Pillars Breakdown -->
        <div>
            <h3 style="font-size: 14px; text-transform: uppercase; color: var(--text-secondary); margin-bottom: 12px; letter-spacing: 0.5px;">Multi-Pillar Risk Engine Breakdown</h3>
            <div class="pillar-grid">
                <!-- Pillar 1 -->
                <div class="pillar-card">
                    <h4><span>1. Customer KYC (30%)</span> <strong>${assessment.kyc_raw_score.toFixed(1)}/100</strong></h4>
                    <div class="pillar-score-bar"><div class="pillar-score-fill" style="width: ${assessment.kyc_raw_score}%"></div></div>
                    <div class="pillar-factor">• Citizenship: ${customer.citizenship} | Residence: ${customer.residence_country}</div>
                    <div class="pillar-factor">• PEP Status: ${customer.pep_status}</div>
                    <div class="pillar-factor">• Adverse Media: ${customer.adverse_media}</div>
                    <div class="pillar-factor">• Sanctions: ${customer.sanction_status}</div>
                </div>

                <!-- Pillar 2 -->
                <div class="pillar-card">
                    <h4><span>2. Purpose & Nature (15%)</span> <strong>${assessment.purpose_raw_score.toFixed(1)}/100</strong></h4>
                    <div class="pillar-score-bar"><div class="pillar-score-fill" style="width: ${assessment.purpose_raw_score}%"></div></div>
                    <div class="pillar-factor">• Purpose: ${customer.declared_purpose_nature}</div>
                    <div class="pillar-factor">• Income: $${customer.annual_income_usd.toLocaleString()}/yr</div>
                    <div class="pillar-factor">• Declared Turnover: $${customer.declared_expected_monthly_turnover_usd.toLocaleString()}/mo</div>
                </div>

                <!-- Pillar 3 -->
                <div class="pillar-card">
                    <h4><span>3. Products & Channel (15%)</span> <strong>${assessment.product_raw_score.toFixed(1)}/100</strong></h4>
                    <div class="pillar-score-bar"><div class="pillar-score-fill" style="width: ${assessment.product_raw_score}%"></div></div>
                    <div class="pillar-factor">• Channel: ${customer.onboarding_channel}</div>
                    <div class="pillar-factor">• Products: ${customer.products_held.join(", ")}</div>
                </div>

                <!-- Pillar 4 -->
                <div class="pillar-card">
                    <h4><span>4. Behavioral / TM (40%)</span> <strong>${assessment.behavioral_raw_score.toFixed(1)}/100</strong></h4>
                    <div class="pillar-score-bar"><div class="pillar-score-fill" style="width: ${assessment.behavioral_raw_score}%; background: ${assessment.behavioral_raw_score > 60 ? '#ef4444' : '#3b82f6'};"></div></div>
                    <div class="pillar-factor">• Triggered Alerts: ${alerts.length}</div>
                    <div class="pillar-factor">• Max Severity: ${assessment.highest_alert_severity || 'None'}</div>
                </div>
            </div>
        </div>

        <!-- AML Alerts Section -->
        <div>
            <h3 style="font-size: 14px; text-transform: uppercase; color: var(--text-secondary); margin-bottom: 12px;">Triggered Transaction Monitoring Alerts (${alerts.length})</h3>
            ${alerts.length === 0 ? '<div style="color: var(--tier-low); font-size: 13px;">✓ Zero transaction monitoring anomalies detected.</div>' : ''}
            ${alerts.map(alt => `
                <div class="alert-item ${alt.severity}">
                    <div class="alert-title">
                        <span>[${alt.rule_id}] ${alt.rule_name}</span>
                        <span class="badge badge-${alt.severity}">${alt.severity}</span>
                    </div>
                    <div class="alert-desc">${alt.summary}</div>
                    <div style="font-size: 11px; color: var(--text-muted); margin-top: 6px;">Supporting Tx: ${alt.supporting_transaction_ids.join(", ") || 'N/A'}</div>
                </div>
            `).join('')}
        </div>

        <!-- Action Checklist -->
        <div style="background: var(--bg-card); border: 1px solid var(--border-color); padding: 18px; border-radius: 8px;">
            <h3 style="font-size: 14px; text-transform: uppercase; color: var(--tier-med); margin-bottom: 12px;">Compliance & EDD Audit Checklist</h3>
            ${checklist.map((item, idx) => `
                <div class="checklist-item">
                    <input type="checkbox" id="chk-${idx}">
                    <label for="chk-${idx}">${item}</label>
                </div>
            `).join('')}
        </div>

        <!-- Transactions Table -->
        <div>
            <h3 style="font-size: 14px; text-transform: uppercase; color: var(--text-secondary); margin-bottom: 12px;">Recent Transaction History (${transactions.length} Records)</h3>
            <div style="max-height: 300px; overflow-y: auto; border: 1px solid var(--border-color); border-radius: 6px;">
                <table>
                    <thead>
                        <tr>
                            <th>Tx ID</th>
                            <th>Timestamp</th>
                            <th>Type</th>
                            <th>Dir</th>
                            <th>Amount</th>
                            <th>Counterparty</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${transactions.map(t => `
                            <tr>
                                <td style="font-family: monospace; font-size: 11px;">${t.transaction_id} ${t.is_suspicious_synthetic ? '<span style="color: #ef4444; font-weight: bold;">*</span>' : ''}</td>
                                <td>${t.timestamp.replace("T", " ").substring(0, 16)}</td>
                                <td>${t.transaction_type}</td>
                                <td><span class="badge badge-${t.direction.toLowerCase()}">${t.direction}</span></td>
                                <td style="font-weight: 700; color: ${t.direction === 'INBOUND' ? 'var(--tier-low)' : 'var(--text-primary)'};">$${t.amount_usd.toLocaleString(undefined, {minimumFractionDigits: 2})}</td>
                                <td>${t.counterparty_name} <span style="color: var(--text-muted); font-size: 11px;">(${t.counterparty_country})</span></td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        </div>
    `;
}

function initSimulator() {
    const simBtn = document.getElementById("run-simulation-btn");
    if (!simBtn) return;

    simBtn.addEventListener("click", async () => {
        const payload = {
            customer: {
                first_name: document.getElementById("sim-fname").value,
                last_name: document.getElementById("sim-lname").value,
                citizenship: document.getElementById("sim-citizenship").value,
                residence_country: document.getElementById("sim-residence").value,
                tax_residence_country: document.getElementById("sim-tax").value,
                occupation: document.getElementById("sim-occupation").value,
                occupation_risk_key: document.getElementById("sim-occupation").value,
                annual_income_usd: parseFloat(document.getElementById("sim-income").value) || 60000,
                net_worth_usd: parseFloat(document.getElementById("sim-networth").value) || 150000,
                declared_expected_monthly_turnover_usd: parseFloat(document.getElementById("sim-turnover").value) || 5000,
                declared_expected_max_single_tx_usd: parseFloat(document.getElementById("sim-maxtx").value) || 2000,
                declared_purpose_nature: document.getElementById("sim-purpose").value,
                onboarding_channel: document.getElementById("sim-channel").value,
                pep_status: document.getElementById("sim-pep").value,
                adverse_media: document.getElementById("sim-media").value,
                sanction_status: document.getElementById("sim-sanction").value,
                products_held: Array.from(document.querySelectorAll("#sim-products input:checked")).map(el => el.value)
            },
            transactions: []
        };

        // Add scenario transactions if selected
        const scenario = document.getElementById("sim-scenario").value;
        const now = new Date();
        if (scenario === "STRUCTURING") {
            for (let i = 0; i < 4; i++) {
                payload.transactions.push({
                    transaction_id: `SIM-STRUC-${i+1}`,
                    timestamp: new Date(now.getTime() - (i * 2 * 24 * 3600 * 1000)).toISOString(),
                    transaction_type: "CASH_DEPOSIT",
                    direction: "INBOUND",
                    amount_usd: 9400.0 + (i * 100),
                    counterparty_name: "Branch Teller #102 - Cash Desk",
                    counterparty_country: payload.customer.residence_country,
                    counterparty_category: "ATM_BRANCH",
                    channel: "BRANCH_TELLER",
                    reference_narrative: "Personal savings cash deposit"
                });
            }
        } else if (scenario === "MULE") {
            const inTime = new Date(now.getTime() - (36 * 3600 * 1000));
            payload.transactions.push({
                transaction_id: "SIM-MULE-IN",
                timestamp: inTime.toISOString(),
                transaction_type: "INTERNATIONAL_WIRE_IN",
                direction: "INBOUND",
                amount_usd: 35000.0,
                counterparty_name: "Apex Offshore Consulting",
                counterparty_country: "VG",
                counterparty_category: "OFFSHORE_CORP",
                channel: "SWIFT",
                reference_narrative: "Consulting retainer transfer"
            });
            payload.transactions.push({
                transaction_id: "SIM-MULE-OUT",
                timestamp: new Date(inTime.getTime() + (18 * 3600 * 1000)).toISOString(),
                transaction_type: "CRYPTO_PURCHASE",
                direction: "OUTBOUND",
                amount_usd: 33500.0,
                counterparty_name: "Binance P2P Exchange",
                counterparty_country: "SC",
                counterparty_category: "CRYPTO_EXCHANGE",
                channel: "WEB_PORTAL",
                reference_narrative: "USDT conversion settlement"
            });
        } else if (scenario === "BLACKLIST") {
            payload.transactions.push({
                transaction_id: "SIM-BL-01",
                timestamp: now.toISOString(),
                transaction_type: "INTERNATIONAL_WIRE_OUT",
                direction: "OUTBOUND",
                amount_usd: 48000.0,
                counterparty_name: "Tehran Commercial Transit Ltd",
                counterparty_country: "IR",
                counterparty_category: "OFFSHORE_CORP",
                channel: "SWIFT",
                reference_narrative: "Goods consignment settlement"
            });
        }

        try {
            simBtn.textContent = "Calculating Risk Score...";
            const res = await fetch("/api/simulate", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload)
            });
            const result = await res.json();
            renderSimulationResult(result);
        } catch (err) {
            console.error("Simulation error:", err);
        } finally {
            simBtn.textContent = "Run Real-Time Risk Engine Scoring";
        }
    });
}

function renderSimulationResult(res) {
    const out = document.getElementById("simulation-result");
    out.style.display = "block";
    out.scrollIntoView({ behavior: "smooth" });

    out.innerHTML = `
        <div style="background: var(--bg-card); border: 2px solid ${res.risk_tier === 'CRITICAL' ? 'var(--tier-crit)' : res.risk_tier === 'HIGH' ? 'var(--tier-high)' : 'var(--accent-blue)'}; border-radius: 8px; padding: 20px;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px;">
                <div>
                    <h3 style="font-size: 18px;">Simulation Assessment Result</h3>
                    <p style="color: var(--text-secondary); font-size: 13px;">${res.executive_summary}</p>
                </div>
                <div style="text-align: right;">
                    <span class="badge badge-${res.risk_tier}" style="font-size: 14px; padding: 6px 12px;">${res.risk_tier} TIER</span>
                    <div style="font-size: 26px; font-weight: 800; margin-top: 4px;">${res.composite_score.toFixed(1)} / 100</div>
                </div>
            </div>

            <div style="padding: 10px 14px; background: rgba(59,130,246,0.1); border-left: 3px solid var(--accent-blue); margin-bottom: 16px; font-size: 13px;">
                <strong>Governance Directive:</strong> ${res.recommended_action}
            </div>

            <div class="pillar-grid">
                <div class="pillar-card">
                    <h4><span>KYC Demographics</span> <strong>${res.kyc_pillar.raw_score.toFixed(1)}/100</strong></h4>
                    <div class="pillar-score-bar"><div class="pillar-score-fill" style="width: ${res.kyc_pillar.raw_score}%"></div></div>
                </div>
                <div class="pillar-card">
                    <h4><span>Purpose & Nature</span> <strong>${res.purpose_pillar.raw_score.toFixed(1)}/100</strong></h4>
                    <div class="pillar-score-bar"><div class="pillar-score-fill" style="width: ${res.purpose_pillar.raw_score}%"></div></div>
                </div>
                <div class="pillar-card">
                    <h4><span>Products & Channels</span> <strong>${res.product_pillar.raw_score.toFixed(1)}/100</strong></h4>
                    <div class="pillar-score-bar"><div class="pillar-score-fill" style="width: ${res.product_pillar.raw_score}%"></div></div>
                </div>
                <div class="pillar-card">
                    <h4><span>Behavioral / TM</span> <strong>${res.behavioral_pillar.raw_score.toFixed(1)}/100</strong></h4>
                    <div class="pillar-score-bar"><div class="pillar-score-fill" style="width: ${res.behavioral_pillar.raw_score}%"></div></div>
                </div>
            </div>

            ${res.alerts.length > 0 ? `
                <div style="margin-top: 16px;">
                    <h4 style="font-size: 13px; color: var(--text-secondary); margin-bottom: 8px;">Triggered Alerts (${res.alerts.length}):</h4>
                    ${res.alerts.map(a => `
                        <div class="alert-item ${a.severity}">
                            <div class="alert-title"><span>[${a.rule_id}] ${a.rule_name}</span> <span class="badge badge-${a.severity}">${a.severity}</span></div>
                            <div class="alert-desc">${a.summary}</div>
                        </div>
                    `).join('')}
                </div>
            ` : '<div style="margin-top: 16px; color: var(--tier-low); font-size: 13px;">✓ Zero alerts triggered.</div>'}
        </div>
    `;
}
