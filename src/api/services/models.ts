import { http } from '../http';
import { seg, spaceBase } from '../paths';
import type {
  Credential,
  CredentialKeyInput,
  CredentialProbeOptions,
  CredentialVerifyResult,
  EgressPolicy,
  EgressPolicyUpdate,
  SpaceEndpointView,
} from '../types';

export const modelsApi = {
  listEndpoints: (spaceId: string) =>
    http.get<SpaceEndpointView[]>(`${spaceBase(spaceId)}/model-endpoints`),

  getEgressPolicy: (spaceId: string) =>
    http.get<EgressPolicy>(`${spaceBase(spaceId)}/egress-policy`),

  updateEgressPolicy: (spaceId: string, body: EgressPolicyUpdate) =>
    http.put<EgressPolicy>(`${spaceBase(spaceId)}/egress-policy`, { body }),

  listCredentials: (spaceId: string) => http.get<Credential[]>(`${spaceBase(spaceId)}/credentials`),

  createCredential: (
    spaceId: string,
    body: CredentialKeyInput & { endpoint_id: string; name: string },
  ) => http.post<Credential>(`${spaceBase(spaceId)}/credentials`, { body }),

  verifyCredential: (spaceId: string, id: string, body?: CredentialProbeOptions) =>
    http.post<CredentialVerifyResult>(`${spaceBase(spaceId)}/credentials/${seg(id)}/verify`, {
      body,
    }),

  rotateCredential: (spaceId: string, id: string, body: CredentialKeyInput) =>
    http.post<Credential>(`${spaceBase(spaceId)}/credentials/${seg(id)}/rotate`, {
      body,
    }),

  revokeCredential: (spaceId: string, id: string) =>
    http.del<Credential>(`${spaceBase(spaceId)}/credentials/${seg(id)}`),
};
