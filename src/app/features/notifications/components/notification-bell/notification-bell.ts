import { CommonModule } from '@angular/common';
import { Component, ElementRef, HostListener, OnDestroy, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { interval, Subscription } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { TagModule } from 'primeng/tag';
import { AuthService } from '../../../../core/auth/auth.service';
import { NotificationItem, NotificationService } from '../../services/notification.service';

@Component({
  selector: 'app-notification-bell',
  imports: [CommonModule, ButtonModule, TagModule],
  templateUrl: './notification-bell.html',
  styleUrl: './notification-bell.scss'
})
export class NotificationBell implements OnInit, OnDestroy {
  panelOpen = false;
  loading = false;
  unreadCount = 0;
  recentItems: NotificationItem[] = [];
  private readonly subscriptions = new Subscription();

  constructor(
    public readonly notificationService: NotificationService,
    public readonly authService: AuthService,
    private readonly router: Router,
    private readonly elementRef: ElementRef<HTMLElement>
  ) {}

  ngOnInit(): void {
    this.subscriptions.add(
      this.notificationService.unreadCount$.subscribe(count => {
        this.unreadCount = count;
      })
    );
    this.refreshCount();
    this.subscriptions.add(
      interval(60000).subscribe(() => this.refreshCount())
    );
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (this.panelOpen && !this.elementRef.nativeElement.contains(event.target as Node)) {
      this.panelOpen = false;
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.panelOpen = false;
  }

  togglePanel(): void {
    this.panelOpen = !this.panelOpen;
    if (this.panelOpen) {
      this.loadRecent();
    }
  }

  canNavigate(item: NotificationItem): boolean {
    if (!item.actionRoute) {
      return false;
    }
    return !item.adminOnlyAction || this.authService.isAdmin();
  }

  openItem(item: NotificationItem): void {
    const navigate = () => {
      this.panelOpen = false;
      if (this.canNavigate(item) && item.actionRoute) {
        this.router.navigateByUrl(item.actionRoute);
      }
    };

    if (!item.read) {
      this.notificationService.markRead(item.id).subscribe({
        next: res => {
          item.read = res.read;
          item.readAt = res.readAt;
          navigate();
        },
        error: () => navigate()
      });
    } else {
      navigate();
    }
  }

  markAllRead(): void {
    this.notificationService.markAllRead().subscribe({
      next: () => {
        this.recentItems = this.recentItems.map(item => ({ ...item, read: true }));
      },
      error: () => { /* Ignore transient failures in quick panel */ }
    });
  }

  viewAll(): void {
    this.panelOpen = false;
    this.router.navigate(['/notifications']);
  }

  private refreshCount(): void {
    this.notificationService.refreshUnreadCount().subscribe({
      error: () => { /* Keep current count if polling fails transiently */ }
    });
  }

  private loadRecent(): void {
    this.loading = true;
    this.notificationService.list({ page: 0, size: 8 }).subscribe({
      next: response => {
        this.recentItems = response.items;
        this.loading = false;
      },
      error: () => {
        this.loading = false;
      }
    });
  }
}
