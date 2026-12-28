#include "banana/report.hpp"

#include <ctime>

namespace banana::report {

namespace {

Json fact_json(const Fact& fact) {
    Json out = Json::object();
    out.set("status", Json::string(status_name(fact.status)));
    if (fact.is_detected()) out.set("value", Json::string(fact.value));
    out.set("source", Json::string(fact.source));
    if (fact.status == Status::Error) out.set("error", Json::string(fact.error));
    return out;
}

Json features_json(const std::vector<rules::FeatureResult>& features) {
    Json list = Json::array();
    for (const auto& feature : features) {
        Json item = Json::object();
        item.set("id", Json::string(feature.id));
        item.set("state", Json::string(rules::state_name(feature.state)));
        item.set("reason", Json::string(feature.reason));
        if (!feature.fallback.empty()) item.set("fallback", Json::string(feature.fallback));
        list.push(item);
    }
    return list;
}

Json attention_json(const std::vector<Attention>& items) {
    Json list = Json::array();
    for (const auto& item : items) {
        Json entry = Json::object();
        entry.set("kind", Json::string(item.kind));
        entry.set("subject", Json::string(item.subject));
        entry.set("message", Json::string(item.message));
        list.push(entry);
    }
    return list;
}

}  // namespace

Json build(const Hardware& hw, const std::vector<rules::FeatureResult>& features,
           const std::string& generated_at) {
    Json doc = Json::object();
    doc.set("schema", Json::string(kSchemaName));
    doc.set("schema_version", Json::number(kSchemaVersion));
    doc.set("generated_at", Json::string(generated_at));
    doc.set("source", Json::string("read-only scan of sysfs and procfs"));
    // The scanner never assigns a support tier. Tiers come only from dated records in
    // docs/HARDWARE_COMPATIBILITY.md (ARCHITECTURE §2.5).
    doc.set("support_tier", Json::string("not-assigned"));

    Json cpu = Json::object();
    cpu.set("vendor_class", Json::string(hw.cpu.vendor));
    cpu.set("vendor_id", fact_json(hw.cpu.vendor_id));
    cpu.set("model", fact_json(hw.cpu.model));
    cpu.set("virtualization_extension", fact_json(hw.cpu.virtualization_extension));
    cpu.set("hypervisor_flag", fact_json(hw.cpu.hypervisor));
    doc.set("cpu", cpu);

    Json firmware = Json::object();
    firmware.set("uefi", fact_json(hw.firmware.uefi));
    firmware.set("secure_boot", fact_json(hw.firmware.secure_boot));
    doc.set("firmware", firmware);

    // Shown for bug reports only. Never used by compatibility rules.
    Json display = Json::object();
    display.set("sys_vendor", fact_json(hw.display.sys_vendor));
    display.set("product_name", fact_json(hw.display.product_name));
    doc.set("machine_labels_for_reports_only", display);

    Json gpus = Json::array();
    for (const auto& gpu : hw.gpus) {
        Json item = Json::object();
        item.set("id", Json::string(gpu.id));
        item.set("vendor_class", Json::string(gpu.vendor));
        item.set("vendor_id", fact_json(gpu.vendor_id));
        item.set("device_id", fact_json(gpu.device_id));
        item.set("driver", fact_json(gpu.driver));
        item.set("driver_class", Json::string(gpu.driver_class));
        Json connectors = Json::array();
        for (const auto& connector : gpu.connectors) {
            Json c = Json::object();
            c.set("name", Json::string(connector.name));
            c.set("status", fact_json(connector.status));
            connectors.push(c);
        }
        item.set("connectors", connectors);
        gpus.push(item);
    }
    doc.set("gpus", gpus);

    Json wifi = Json::array();
    for (const auto& w : hw.wireless) {
        Json item = Json::object();
        item.set("interface", Json::string(w.name));
        wifi.push(item);
    }
    doc.set("wifi_interfaces", wifi);

    Json bluetooth = Json::array();
    for (const auto& b : hw.bluetooth) {
        Json item = Json::object();
        item.set("adapter", Json::string(b.name));  // address is never read
        bluetooth.push(item);
    }
    doc.set("bluetooth_adapters", bluetooth);

    Json audio = Json::array();
    for (const auto& card : hw.audio) {
        Json item = Json::object();
        item.set("name", Json::string(card.name));
        item.set("card_id", fact_json(card.card_id));
        item.set("driver", fact_json(card.driver));
        audio.push(item);
    }
    doc.set("audio_cards", audio);

    Json storage = Json::array();
    for (const auto& disk : hw.storage) {
        Json item = Json::object();
        item.set("name", Json::string(disk.name));
        item.set("model", fact_json(disk.model));
        item.set("rotational", fact_json(disk.rotational));
        storage.push(item);
    }
    doc.set("storage_devices", storage);

    Json subsystems = Json::object();
    subsystems.set("drm", fact_json(hw.drm_class));
    subsystems.set("net", fact_json(hw.net_class));
    subsystems.set("bluetooth", fact_json(hw.bluetooth_class));
    subsystems.set("sound", fact_json(hw.sound_class));
    subsystems.set("block", fact_json(hw.block_class));
    subsystems.set("render_nodes", fact_json(hw.render_nodes));
    doc.set("subsystem_visibility", subsystems);

    doc.set("features", features_json(features));
    doc.set("needs_attention", attention_json(needs_attention(hw)));
    return doc;
}

std::string render(const Hardware& hw, const std::string& generated_at) {
    const auto features = rules::evaluate(rules::flatten(hw), rules::default_rules());
    return build(hw, features, generated_at).dump();
}

std::string utc_now_iso8601() {
    const std::time_t now = std::time(nullptr);
    std::tm tm {};
    gmtime_r(&now, &tm);
    char buf[32];
    std::strftime(buf, sizeof(buf), "%Y-%m-%dT%H:%M:%SZ", &tm);
    return buf;
}

}  // namespace banana::report
