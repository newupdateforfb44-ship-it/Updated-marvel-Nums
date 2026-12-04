import { benotpService } from './benotpService.js';
import { grizzlyService } from './grizzly.js';

/**
 * One front door for number providers. New orders use Grizzly SMS (serverId "grizzly").
 * Orders bought earlier from the old BenOTP servers keep working because they still carry server1/2/3.
 */
export type NumberServerId = 'server1' | 'server2' | 'server3' | 'grizzly';
const isG = (s: string) => s === 'grizzly';

export const numberProvider = {
  getServers: () => grizzlyService.getServers(),
  getCountries: (serverId: NumberServerId) => (isG(serverId) ? grizzlyService.getCountries() : benotpService.getCountries(serverId as any)),
  getServices: (serverId: NumberServerId, countryId: string) => (isG(serverId) ? grizzlyService.getServices(countryId) : benotpService.getServices(serverId as any, countryId)),
  getRealtimePrice: (serverId: NumberServerId, countryId: string, service: string) => (isG(serverId) ? grizzlyService.getRealtimePrice(countryId, service) : benotpService.getRealtimePrice(serverId as any, countryId, service)),
  purchaseNumber: (serverId: NumberServerId, countryId: string, service: string, quotedProviderPrice?: number) => (isG(serverId) ? grizzlyService.purchaseNumber(countryId, service, quotedProviderPrice) : benotpService.purchaseNumber(serverId as any, countryId, service)),
  checkOtpStatus: (serverId: NumberServerId, providerOrderId: string) => (isG(serverId) ? grizzlyService.checkOtpStatus(providerOrderId) : benotpService.checkOtpStatus(serverId as any, providerOrderId)),
  cancelOrder: (serverId: NumberServerId, providerOrderId: string) => (isG(serverId) ? grizzlyService.cancelOrder(providerOrderId) : benotpService.cancelOrder(serverId as any, providerOrderId)),
  finishOrder: (serverId: NumberServerId, providerOrderId: string) => { if (isG(serverId)) grizzlyService.finishOrder(providerOrderId); },
  getBalance: () => grizzlyService.getBalance()
};
