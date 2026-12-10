// Type-only: declares the $localize global for the spec program. The runtime
// polyfill is already loaded by the test builder.
import type {} from "@angular/localize/init";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { signal } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { provideRouter, Router } from "@angular/router";
import { MonitorListComponent } from "./monitor-list.component";
import { OrganizationsService } from "src/app/api/organizations.service";
import { EnvironmentsService } from "src/app/api/environments.service";
import { client } from "src/app/shared/api/api";

const MONITORS_URL = "/api/0/organizations/{organization_id_or_slug}/monitors/";

function monitor(id: number, name: string, envName: string | null) {
  return {
    id,
    name,
    url: `https://${name}.example.com`,
    monitorType: "GET",
    projectName: "kiln",
    environmentID: envName ? id : null,
    envName,
    isUp: true,
    lastChange: null,
    checks: [],
  };
}

interface GetInit {
  params?: { query?: Record<string, unknown> };
}

describe("MonitorListComponent environment", () => {
  let fixture: ComponentFixture<MonitorListComponent>;
  let component: MonitorListComponent;
  let getSpy: ReturnType<typeof vi.spyOn>;

  function respond(data: unknown[]) {
    return {
      data,
      error: undefined,
      response: new Response(null, {
        status: 200,
        headers: {
          link: '<http://localhost/>; rel="next"; results="false"; cursor=""',
          "x-hits": String(data.length),
          "x-max-hits": String(data.length),
        },
      }),
    };
  }

  // Stub at the openapi-fetch client, the seam the resource calls.
  beforeEach(async () => {
    getSpy = vi
      .spyOn(client, "GET")
      .mockImplementation((async (url: string) =>
        respond(
          url === MONITORS_URL
            ? [
                monitor(1, "api", "production"),
                monitor(2, "worker", "staging"),
                monitor(3, "docs", null),
              ]
            : [],
        )) as unknown as typeof client.GET);

    await TestBed.configureTestingModule({
      imports: [MonitorListComponent],
      providers: [
        provideRouter([]),
        {
          provide: OrganizationsService,
          useValue: {
            activeOrganizationSlug: signal("org"),
            canWriteProject: signal(false),
            orgPath: (slug: string) => ({ organization_id_or_slug: slug }),
          },
        },
        {
          provide: EnvironmentsService,
          useValue: {
            orgEnvironments: signal([
              { id: 1, name: "production" },
              { id: 2, name: "staging" },
            ]),
            reload: () => undefined,
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(MonitorListComponent);
    component = fixture.componentInstance;
  });

  async function settle() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function rows() {
    return Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll("tr.monitor-row"),
    );
  }

  function badge(row: Element) {
    return row.querySelector(".environment-tag")?.textContent?.trim();
  }

  function monitorQueries() {
    return (getSpy.mock.calls as [string, GetInit][])
      .filter(([url]) => url === MONITORS_URL)
      .map(([, init]) => init.params?.query ?? {});
  }

  it("shows each monitor's environment, and nothing for a monitor without one", async () => {
    await settle();
    expect(rows().map(badge)).toEqual(["production", "staging", undefined]);
  });

  it("offers the organization's environments", async () => {
    await settle();
    expect(component.environmentNames()).toEqual(["production", "staging"]);
    expect(component.environmentForm.enabled).toBe(true);
  });

  it("asks the API for the environment in the URL", async () => {
    fixture.componentRef.setInput("environment", "staging");
    await settle();
    expect(monitorQueries().at(-1)?.["environment"]).toBe("staging");
    expect(component.environmentForm.value.environment).toBe("staging");
  });

  it("asks for every environment when none is chosen", async () => {
    await settle();
    expect(monitorQueries().at(-1)?.["environment"]).toBeUndefined();
    expect(component.environmentForm.value.environment).toBeNull();
  });

  it("puts the chosen environment in the URL and starts from the first page", async () => {
    await settle();
    const navigate = vi
      .spyOn(TestBed.inject(Router), "navigate")
      .mockResolvedValue(true);
    component.filterByEnvironment({ value: "production" } as never);
    expect(navigate).toHaveBeenCalledWith([], {
      queryParams: { cursor: null, environment: "production" },
      queryParamsHandling: "merge",
    });
  });
});
