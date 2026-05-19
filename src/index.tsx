import {
  registerRoute,
  registerSidebarEntry,
} from '@kinvolk/headlamp-plugin/lib';
import { makeCustomResourceClass } from '@kinvolk/headlamp-plugin/lib/K8s/crd';
import { SectionBox, NameValueTable } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import { Box, Chip, Grid, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material';
import React from 'react';
import { Link, useParams } from 'react-router-dom';

// ─── 1. Define the Metal3 CRD ─────────────────────────────────────────────

const BareMetalHost = makeCustomResourceClass({
  apiInfo: [{ group: 'metal3.io', version: 'v1alpha1' }],
  isNamespaced: true,
  kind: 'BareMetalHost',
  pluralName: 'baremetalhosts',
  singularName: 'baremetalhost',
});

// ─── 2. Status helper ─────────────────────────────────────────────────────
// Kubernetes doesn't allow users to set status directly via kubectl apply.
// When the real Metal3 operator is running, status is populated normally.
// For demo objects (no operator), we store status in an annotation as JSON
// and parse it here as a fallback.

function getStatus(raw: any) {
  if (raw?.status?.provisioning?.state) return raw.status;
  try {
    const annotation = raw?.metadata?.annotations?.['baremetalhost.metal3.io/status'];
    if (annotation) return JSON.parse(annotation);
  } catch (e) {
    console.error('Failed to parse BMH status annotation', e);
  }
  return {};
}

// ─── 3. Shared UI Components ──────────────────────────────────────────────

function ProvisioningBadge({ state }: { state: string }) {
  let color: 'success' | 'warning' | 'error' | 'info' | 'default' = 'default';
  const s = (state || 'unknown').toLowerCase();

  if (s === 'provisioned') color = 'success';
  else if (s === 'provisioning' || s === 'inspecting' || s === 'registering') color = 'info';
  else if (s === 'available' || s === 'ready' || s === 'deprovisioning') color = 'warning';
  else if (s.includes('error')) color = 'error';

  return (
    <Chip
      label={state || 'unknown'}
      color={color}
      size="small"
      variant="outlined"
      sx={{ fontWeight: 500, height: '22px' }}
    />
  );
}

function PowerBadge({ isPoweredOn }: { isPoweredOn: boolean | undefined }) {
  if (isPoweredOn === undefined) return <Chip label="Unknown" size="small" variant="outlined" />;
  return (
    <Chip
      label={isPoweredOn ? 'Powered ON' : 'Powered OFF'}
      color={isPoweredOn ? 'success' : 'default'}
      size="small"
      sx={{ fontWeight: 500, height: '22px' }}
    />
  );
}

// ─── 4. BareMetalHost LIST page ───────────────────────────────────────────

function BareMetalHostsListPage() {
  const [hosts, error] = BareMetalHost.useList();
  const params = useParams<{ cluster: string }>();
  const cluster = params?.cluster || window.location.pathname.split('/')[2];

  return (
    <SectionBox title="Bare Metal Hosts (Metal3)">
      {error && (
        <Typography color="error">Error loading hosts: {error.message}</Typography>
      )}
      {!hosts && !error && (
        <Typography>Loading hardware...</Typography>
      )}

      {hosts && (
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>Host Name</TableCell>
              <TableCell>Namespace</TableCell>
              <TableCell>Power State</TableCell>
              <TableCell>Provisioning State</TableCell>
              <TableCell>BMC Address</TableCell>
              <TableCell>Boot MAC</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {hosts.map((host: any) => {
              const raw = host?.jsonData ?? host;
              const name = raw?.metadata?.name ?? '-';
              const ns = raw?.metadata?.namespace ?? 'default';
              const bmcAddress = raw?.spec?.bmc?.address ?? '-';
              const mac = raw?.spec?.bootMACAddress ?? '-';
              const status = getStatus(raw);
              const provState = status?.provisioning?.state ?? 'unknown';
              const poweredOn = status?.poweredOn;

              return (
                <TableRow key={`${ns}-${name}`}>
                  <TableCell>
                    <Link to={`/c/${cluster}/metal3/hosts/${ns}/${name}`}>
                      {name}
                    </Link>
                  </TableCell>
                  <TableCell>{ns}</TableCell>
                  <TableCell>
                    <PowerBadge isPoweredOn={poweredOn} />
                  </TableCell>
                  <TableCell>
                    <ProvisioningBadge state={provState} />
                  </TableCell>
                  <TableCell sx={{ fontFamily: 'monospace', fontSize: '12px' }}>
                    {bmcAddress}
                  </TableCell>
                  <TableCell sx={{ fontFamily: 'monospace', fontSize: '12px' }}>
                    {mac}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </SectionBox>
  );
}

// ─── 5. BareMetalHost DETAIL page ─────────────────────────────────────────

function BareMetalHostDetailPage() {
  const params = useParams<{ namespace: string; name: string; cluster: string }>();
  const cluster = params?.cluster || window.location.pathname.split('/')[2];
  const { namespace, name } = params;

  const [host, error] = BareMetalHost.useGet(name, namespace);

  if (error) return <Typography color="error">Error: {error.message}</Typography>;
  if (!host) return <Typography>Loading...</Typography>;

  const raw = (host as any)?.jsonData ?? host;
  const status = getStatus(raw);
  const provState = status?.provisioning?.state ?? 'unknown';
  const poweredOn = status?.poweredOn;
  const errorMessage = status?.errorMessage;
  const hardware = status?.hardware ?? null;
  const nics = hardware?.nics ?? [];
  const storage = hardware?.storage ?? [];

  return (
    <Box>
      <Box mb={2}>
        <Typography variant="h5" component="h1">
          Bare Metal Host: {name}
        </Typography>
      </Box>

      {/* Status Cards */}
      <Grid container spacing={2} mb={3}>
        <Grid item xs={12} sm={4}>
          <SectionBox title="Power State">
            <PowerBadge isPoweredOn={poweredOn} />
          </SectionBox>
        </Grid>
        <Grid item xs={12} sm={4}>
          <SectionBox title="Provisioning State">
            <ProvisioningBadge state={provState} />
          </SectionBox>
        </Grid>
        <Grid item xs={12} sm={4}>
          <SectionBox title="Desired Online Status">
            <Chip
              label={raw?.spec?.online ? 'Online' : 'Offline'}
              color={raw?.spec?.online ? 'primary' : 'default'}
              size="small"
            />
          </SectionBox>
        </Grid>
      </Grid>

      {/* Error banner */}
      {errorMessage && (
        <Box mb={3} p={2} sx={{ border: '1px solid #f44336', borderRadius: 1, backgroundColor: '#ffebee' }}>
          <Typography color="error" variant="body2" sx={{ fontWeight: 'bold' }}>
            Metal3 Error: {errorMessage}
          </Typography>
        </Box>
      )}

      {/* BMC + Hardware */}
      <Grid container spacing={2} mb={3}>
        <Grid item xs={12} md={6}>
          <SectionBox title="Baseboard Management (BMC)">
            <NameValueTable
              rows={[
                {
                  name: 'Protocol / Address',
                  value: (
                    <span style={{ fontFamily: 'monospace', fontSize: '12px' }}>
                      {raw?.spec?.bmc?.address ?? '-'}
                    </span>
                  ),
                },
                {
                  name: 'Credentials Secret',
                  value: raw?.spec?.bmc?.credentialsName ? (
                    <Link to={`/c/${cluster}/namespaces/${namespace}/secrets/${raw.spec.bmc.credentialsName}`}>
                      {raw.spec.bmc.credentialsName}
                    </Link>
                  ) : 'None',
                },
                {
                  name: 'Boot MAC Address',
                  value: (
                    <span style={{ fontFamily: 'monospace', fontSize: '12px' }}>
                      {raw?.spec?.bootMACAddress ?? '-'}
                    </span>
                  ),
                },
                {
                  name: 'Boot Mode',
                  value: status?.provisioning?.bootMode || '-',
                },
              ]}
            />
          </SectionBox>
        </Grid>
        <Grid item xs={12} md={6}>
          <SectionBox title="Discovered Hardware">
            <NameValueTable
              rows={[
                { name: 'Architecture', value: hardware?.cpu?.arch ?? 'Unknown' },
                { name: 'CPU Model', value: hardware?.cpu?.model ?? 'Unknown' },
                { name: 'CPU Cores', value: String(hardware?.cpu?.count ?? 'Unknown') },
                {
                  name: 'Memory (RAM)',
                  value: hardware?.ramMebibytes
                    ? `${(hardware.ramMebibytes / 1024).toFixed(1)} GB`
                    : 'Unknown',
                },
                { name: 'Vendor', value: hardware?.systemVendor?.manufacturer ?? 'Unknown' },
                { name: 'Product', value: hardware?.systemVendor?.productName ?? 'Unknown' },
              ]}
            />
          </SectionBox>
        </Grid>
      </Grid>

      {/* NICs */}
      {nics.length > 0 && (
        <Box mb={3}>
          <SectionBox title={`Network Interfaces (${nics.length})`}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Name</TableCell>
                  <TableCell>MAC Address</TableCell>
                  <TableCell>IP</TableCell>
                  <TableCell>Speed</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {nics.map((nic: any, i: number) => (
                  <TableRow key={i}>
                    <TableCell>{nic?.name ?? '-'}</TableCell>
                    <TableCell sx={{ fontFamily: 'monospace', fontSize: '12px' }}>
                      {nic?.mac ?? '-'}
                    </TableCell>
                    <TableCell sx={{ fontFamily: 'monospace', fontSize: '12px' }}>
                      {nic?.ip || '-'}
                    </TableCell>
                    <TableCell>{nic?.speedGbps ? `${nic.speedGbps} Gbps` : '-'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </SectionBox>
        </Box>
      )}

      {/* Storage */}
      {storage.length > 0 && (
        <Box mb={3}>
          <SectionBox title={`Storage Devices (${storage.length})`}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Device</TableCell>
                  <TableCell>Size</TableCell>
                  <TableCell>Type</TableCell>
                  <TableCell>Vendor</TableCell>
                  <TableCell>Model</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {storage.map((disk: any, i: number) => (
                  <TableRow key={i}>
                    <TableCell sx={{ fontFamily: 'monospace', fontSize: '12px' }}>
                      {disk?.name ?? '-'}
                    </TableCell>
                    <TableCell>
                      {disk?.sizeBytes
                        ? `${(disk.sizeBytes / 1e9).toFixed(0)} GB`
                        : '-'}
                    </TableCell>
                    <TableCell>
                      {disk?.rotational === undefined
                        ? '-'
                        : disk.rotational
                        ? 'HDD'
                        : 'SSD'}
                    </TableCell>
                    <TableCell>{disk?.vendor ?? '-'}</TableCell>
                    <TableCell>{disk?.model ?? '-'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </SectionBox>
        </Box>
      )}

      {/* Provisioning info */}
      <Box mb={3}>
        <SectionBox title="Provisioning">
          <NameValueTable
            rows={[
              { name: 'State', value: <ProvisioningBadge state={provState} /> },
              {
                name: 'Image URL',
                value: (
                  <span style={{ fontFamily: 'monospace', fontSize: '11px' }}>
                    {status?.provisioning?.image?.url || '-'}
                  </span>
                ),
              },
              {
                name: 'Consumer',
                value: raw?.spec?.consumerRef?.name ?? '-',
              },
              {
                name: 'Hardware Profile',
                value: status?.hardwareProfile || raw?.spec?.hardwareProfile || '-',
              },
            ]}
          />
        </SectionBox>
      </Box>
    </Box>
  );
}

// ─── 6. Register sidebar + routes ─────────────────────────────────────────

registerSidebarEntry({
  parent: null,
  name: 'metal3',
  label: 'Bare Metal',
  icon: 'mdi:server-network',
  url: '/metal3/hosts',
});

registerSidebarEntry({
  parent: 'metal3',
  name: 'metal3-hosts',
  label: 'Hosts',
  url: '/metal3/hosts',
});

registerRoute({
  name: 'Metal3 Hosts List',
  path: '/metal3/hosts',
  sidebar: 'metal3-hosts',
  component: BareMetalHostsListPage,
  exact: true,
});

registerRoute({
  name: 'Metal3 Host Detail',
  path: '/metal3/hosts/:namespace/:name',
  sidebar: 'metal3-hosts',
  component: BareMetalHostDetailPage,
  exact: true,
});