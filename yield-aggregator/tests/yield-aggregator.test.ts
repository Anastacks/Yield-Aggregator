
import { describe, expect, it, beforeEach } from "vitest";
import { Cl } from "@stacks/transactions";

const accounts = simnet.getAccounts();
const deployer = accounts.get("deployer")!;
const wallet1 = accounts.get("wallet_1")!;

const contractName = "yield-aggregator";

describe("Yield Aggregator Contract", () => {
  beforeEach(() => {
    // Reset simnet state before each test
  });

  describe("Basic Setup and Constants", () => {
    it("should have correct initial platform statistics", () => {
      const { result } = simnet.callReadOnlyFn(
        contractName,
        "get-platform-stats",
        [],
        deployer
      );
      
      expect(result).toBeOk(
        Cl.tuple({
          "total-value-locked": Cl.uint(0),
          "total-vaults": Cl.uint(0),
          "total-strategies": Cl.uint(3), // 3 initial strategies
          "platform-fee-rate": Cl.uint(50), // 0.5%
          "emergency-pause": Cl.bool(false)
        })
      );
    });

    it("should recognize deployer as admin", () => {
      const { result } = simnet.callReadOnlyFn(
        contractName,
        "is-user-admin",
        [Cl.standardPrincipal(deployer)],
        deployer
      );
      
      expect(result).toBeBool(true);
    });

    it("should not recognize regular user as admin", () => {
      const { result } = simnet.callReadOnlyFn(
        contractName,
        "is-user-admin",
        [Cl.standardPrincipal(wallet1)],
        deployer
      );
      
      expect(result).toBeBool(false);
    });

    it("should have pre-initialized strategies", () => {
      // Test strategy 1 - STX Staking
      const { result: strategy1 } = simnet.callReadOnlyFn(
        contractName,
        "get-strategy-info",
        [Cl.uint(1)],
        deployer
      );
      
      expect(strategy1).toBeSome(
        Cl.tuple({
          name: Cl.stringAscii("STX-Staking-Strategy"),
          protocol: Cl.stringAscii("stx-vault"),
          apy: Cl.uint(1200), // 12%
          "tvl-capacity": Cl.uint(100000000000),
          "current-tvl": Cl.uint(0),
          "risk-score": Cl.uint(3),
          "is-active": Cl.bool(true),
          "contract-address": Cl.standardPrincipal(deployer),
          "last-updated": Cl.uint(simnet.blockHeight)
        })
      );

      // Test strategy 2 - Lending Protocol
      const { result: strategy2 } = simnet.callReadOnlyFn(
        contractName,
        "get-strategy-info",
        [Cl.uint(2)],
        deployer
      );
      
      expect(strategy2).toBeSome(
        Cl.tuple({
          name: Cl.stringAscii("Lending-Protocol-Strategy"),
          protocol: Cl.stringAscii("arkadiko"),
          apy: Cl.uint(800), // 8%
          "tvl-capacity": Cl.uint(50000000000),
          "current-tvl": Cl.uint(0),
          "risk-score": Cl.uint(5),
          "is-active": Cl.bool(true),
          "contract-address": Cl.standardPrincipal(deployer),
          "last-updated": Cl.uint(simnet.blockHeight)
        })
      );

      // Test strategy 3 - LP Farming
      const { result: strategy3 } = simnet.callReadOnlyFn(
        contractName,
        "get-strategy-info",
        [Cl.uint(3)],
        deployer
      );
      
      expect(strategy3).toBeSome(
        Cl.tuple({
          name: Cl.stringAscii("LP-Farming-Strategy"),
          protocol: Cl.stringAscii("alex"),
          apy: Cl.uint(1500), // 15%
          "tvl-capacity": Cl.uint(25000000000),
          "current-tvl": Cl.uint(0),
          "risk-score": Cl.uint(7),
          "is-active": Cl.bool(true),
          "contract-address": Cl.standardPrincipal(deployer),
          "last-updated": Cl.uint(simnet.blockHeight)
        })
      );
    });

    it("should return best available APY", () => {
      const { result } = simnet.callReadOnlyFn(
        contractName,
        "get-best-apy",
        [],
        deployer
      );
      
      // Should return 1500 (15%) as it's the highest among the three strategies
      expect(result).toBeUint(1500);
    });

    it("should return empty list for user vaults initially", () => {
      const { result } = simnet.callReadOnlyFn(
        contractName,
        "get-user-vaults",
        [Cl.standardPrincipal(wallet1)],
        deployer
      );
      
      expect(result).toBeList([]);
    });

    it("should return none for non-existent vault", () => {
      const { result } = simnet.callReadOnlyFn(
        contractName,
        "get-vault-info",
        [Cl.uint(999)],
        deployer
      );
      
      expect(result).toBeNone();
    });

    it("should return none for non-existent strategy", () => {
      const { result } = simnet.callReadOnlyFn(
        contractName,
        "get-strategy-info",
        [Cl.uint(999)],
        deployer
      );
      
      expect(result).toBeNone();
    });

    it("should return 0 for user position in non-existent vault", () => {
      const { result } = simnet.callReadOnlyFn(
        contractName,
        "get-user-vault-value",
        [Cl.uint(999), Cl.standardPrincipal(wallet1)],
        deployer
      );
      
      expect(result).toBeUint(0);
    });
  });
});
