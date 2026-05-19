
# headlamp-metal3

A [Headlamp](https://headlamp.dev) plugin that surfaces [Metal3](https://metal3.io/) (Bare Metal Operator) hardware provisioning information directly inside the Headlamp UI — so you can monitor physical server states, power status, and BMC details alongside your standard Kubernetes workloads.

![Bare Metal Hosts List](assets/image1.png)

---

## What it does

- Adds a **Bare Metal** section to the Headlamp sidebar
- Shows all `BareMetalHost` resources with Power State, Provisioning State, BMC Address, and Boot MAC
- Detail page per host — surfacing discovered hardware (CPU, RAM), desired online status, and BMC credential links
- Color-coded status badges for instant visibility into provisioning flows (inspecting, registering, provisioning, available, error)
- Implements a UI fallback for mock data rendering, allowing frontend development without the heavy infrastructure overhead of running a real Metal3 Ironic stack.

![Host Detail Page - Top](assets/image2.png)
![Host Detail Page - Bottom](assets/image3.png)

---

## Prerequisites

Before running this plugin you need:

| Tool | Version | Install |
|---|---|---|
| Node.js | >= 20.11.1 | [nodejs.org](https://nodejs.org) |
| Go | >= 1.24 | [go.dev](https://go.dev) |
| kubectl | any | [kubernetes.io](https://kubernetes.io/docs/tasks/tools/) |
| minikube | any | [minikube.sigs.k8s.io](https://minikube.sigs.k8s.io) |
| Headlamp (source) | >= 0.35 | [github.com/kubernetes-sigs/headlamp](https://github.com/kubernetes-sigs/headlamp) |

*Note: You do **not** need the full `metal3-dev-env` running to test the UI. The demo YAML includes the CRD and mock data.*

---

## Setup

### 1. Start a local Kubernetes cluster

```bash
minikube start

```

Verify it's running:

```bash
kubectl get nodes
# NAME       STATUS   ROLES           AGE   VERSION
# minikube   Ready    control-plane   ...   ...

```

---

### 2. Clone and run Headlamp from source

```bash
git clone [https://github.com/kubernetes-sigs/headlamp.git](https://github.com/kubernetes-sigs/headlamp.git)
cd headlamp
npm install

```

---

### 3. Clone and build this plugin

```bash
# In a separate folder (NOT inside the headlamp repo)
git clone [https://github.com/YourUsername/headlamp-metal3.git](https://github.com/YourUsername/headlamp-metal3.git)
cd headlamp-metal3

npm install
npm run build

```

---

### 4. Copy the plugin into Headlamp's plugins directory

```bash
# Create the plugins directory inside your headlamp repo
mkdir -p /path/to/headlamp/.plugins/metal3

# Copy the built plugin
cp -r dist/* /path/to/headlamp/.plugins/metal3/

```

Replace `/path/to/headlamp` with your actual headlamp repo path. For example:

```bash
mkdir -p ~/headlamp/.plugins/metal3
cp -r dist/* ~/headlamp/.plugins/metal3/

```

---

### 5. Start Headlamp

Open two terminals:

**Terminal 1 — Backend:**

```bash
cd /path/to/headlamp
npm run backend:start -- --plugins-dir .plugins

```

**Terminal 2 — Frontend:**

```bash
cd /path/to/headlamp
npm run frontend:start

```

Open your browser at [http://localhost:3000](https://www.google.com/search?q=http://localhost:3000).

You should see **Bare Metal** in the left sidebar.

---

## Development workflow (auto-rebuild on save)

Instead of manually rebuilding and copying every time you change code, run this in a third terminal:

```bash
cd headlamp-metal3
npm run start
```

This watches for file changes and rebuilds automatically. After each rebuild, just refresh the browser.

---

## Testing with demo hardware

A demo YAML file (`demo-metal3.yaml`) is included that sets up the required `BareMetalHost` Custom Resource Definition (CRD) and creates mock servers covering all possible Metal3 provisioning states.

### Status combinations covered

| Host name | Power State | Provisioning State | Description |
| --- | --- | --- | --- |
| `host-available` | Powered OFF | `available` | Inspected and ready to be provisioned |
| `host-provisioning` | Powered ON | `provisioning` | Currently writing image to disk |
| `host-provisioned` | Powered ON | `provisioned` | Successfully provisioned and running |
| `host-deprovisioning` | Powered ON | `deprovisioning` | Wiping disk to return to available pool |
| `host-inspecting` | Powered ON | `inspecting` | Booting to discover hardware specs |
| `host-registering` | Powered OFF | `registering` | Initial BMC connection phase |
| `host-inspection-error` | Powered OFF | `inspection error` | Failed to retrieve hardware info |
| `host-registration-error` | Powered OFF | `registration error` | Cannot connect to BMC |

### Apply the demo hardware

```bash
# If you have leftover Metal3 webhooks from previous installs, clear them first:
kubectl get validatingwebhookconfigurations -o name | grep -i "baremetal\|metal3" | xargs -r kubectl delete
kubectl get mutatingwebhookconfigurations -o name | grep -i "baremetal\|metal3" | xargs -r kubectl delete

# Apply the CRD and mock hosts
kubectl apply -f demo-metal3.yaml
```

Wait a few seconds then check:

```bash
kubectl get baremetalhosts -n metal3
```

### Refresh Headlamp

Go to [http://localhost:3000](https://www.google.com/search?q=http://localhost:3000) → click **Bare Metal** in the sidebar → you should see all 8 physical servers with their status badges.

---

## What to look for in Headlamp

### Bare Metal Hosts list page

Navigate to **Bare Metal → Hosts** in the sidebar. You will see a table of all physical servers with:

* Colored status badges for Provisioning State (info, success, warning, error)
* Power state indicators (Powered ON / OFF)
* Baseboard Management (BMC) URIs (IPMI/Redfish)
* Clickable namespace links
* Clickable host name → opens detail page

### Host detail page

Click any host name. You will see:

* Top-level status cards (Power, Provisioning, Desired Online Status)
* Highlighted error alerts (if the host is in an error state)
* Baseboard Management details, including a link to the Headlamp Secret view for credentials
* Discovered Hardware table (Architecture, CPU Cores, Memory)

---

## Cleanup

### Delete demo hosts

```bash
kubectl delete -f demo-metal3.yaml
```

### Delete everything (full reset)

```bash
minikube delete
```

Then start from [Setup](https://www.google.com/search?q=%23setup) again with a fresh cluster.

---

## Limitations

* **Read-only** — this plugin currently only displays Metal3 states. It does not yet support triggering power actions (on/off) or initiating reprovisioning.
* **Mock Status Injection** — because strict Kubernetes API rules delete `.status` fields applied via standard YAML, this plugin relies on a UI fallback that reads mock statuses from annotations (`baremetalhost.metal3.io/status`) when running without the real Metal3 operator.
* **Single Namespace** — the demo defaults to the `metal3` namespace, though the plugin supports multi-namespace deployments.

---

## Project structure

```
headlamp-metal3/
├── src/
│   └── index.tsx        ← all plugin code
├── assets/              ← screenshots for README
├── demo-metal3.yaml     ← mock CRD and hardware for testing
├── package.json
└── tsconfig.json

```