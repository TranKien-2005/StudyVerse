"use client";

import { Alert, Button, Card, Space } from "antd";
import { useEffect, useState } from "react";

type Status = "checking" | "ready" | "database-error" | "api-error";

async function getSystemStatus(signal: AbortSignal): Promise<Status> {
  const alive = await fetch("/api/health", { signal, cache: "no-store" });
  if (!alive.ok || (await alive.json()).status !== "ok") {
    return "api-error";
  }

  const ready = await fetch("/api/health/ready", { signal, cache: "no-store" });
  if (!ready.ok || (await ready.json()).database !== "ok") {
    return "database-error";
  }

  return "ready";
}

const statusDetails = {
  checking: { type: "info", title: "Đang kiểm tra kết nối" },
  ready: { type: "success", title: "API và cơ sở dữ liệu đã sẵn sàng" },
  "database-error": { type: "warning", title: "Cơ sở dữ liệu chưa sẵn sàng" },
  "api-error": { type: "error", title: "Chưa kết nối được với API" },
} as const;

export function SystemStatus() {
  const [status, setStatus] = useState<Status>("checking");
  const [check, setCheck] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = AbortSignal.timeout(6000);
    getSystemStatus(AbortSignal.any([controller.signal, timeout]))
      .then((result) => {
        if (!controller.signal.aborted) setStatus(result);
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus("api-error");
      });

    return () => controller.abort();
  }, [check]);

  const { type, title } = statusDetails[status];

  return (
    <Card title="Trạng thái hệ thống">
      <Space orientation="vertical" size="middle" className="status-panel">
        <div aria-live="polite">
          <Alert type={type} title={title} showIcon />
        </div>
        <Button
          loading={status === "checking"}
          onClick={() => {
            setStatus("checking");
            setCheck((previous) => previous + 1);
          }}
        >
          Kiểm tra lại
        </Button>
      </Space>
    </Card>
  );
}

